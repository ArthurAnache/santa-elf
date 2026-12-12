// Delivery rules: when must the order be placed to arrive before Christmas?
//
// Assumption: merchants publish delays in business days (Monday to Friday, French
// public holidays excluded), and an order placed on day D ships counting from D.
// This is the common practice of French merchants, but some publish calendar days:
// an adapter that knows it should convert before building the PriceQuote.

import {
  type IsoDate,
  addBusinessDays,
  minDate,
  subtractBusinessDays,
  todayParis,
} from "@/lib/dates";

/** Arrival must happen on or before Christmas Eve of the current season. */
export function christmasEve(today: IsoDate = todayParis()): IsoDate {
  const year = Number(today.slice(0, 4));
  const eve = `${year}-12-24`;
  // After Christmas, the next season starts.
  return today > eve ? `${year + 1}-12-24` : eve;
}

/** Target arrival date: the recipient's deadline, capped at Christmas Eve. */
export function targetArrivalDate(dateLimiteLivraison: string | undefined, today: IsoDate = todayParis()): IsoDate {
  const eve = christmasEve(today);
  if (!dateLimiteLivraison) return eve;
  return minDate(dateLimiteLivraison.slice(0, 10), eve);
}

export function estimatedArrival(delaiJours: number, orderDay: IsoDate = todayParis()): IsoDate {
  return addBusinessDays(orderDay, delaiJours);
}

export function latestOrderDate(delaiJours: number, target: IsoDate): IsoDate {
  return subtractBusinessDays(target, delaiJours);
}

export type DeliveryCheck = {
  date_arrivee_estimee: IsoDate;
  date_limite_commande: IsoDate;
  a_temps: boolean;
  jours_de_marge: number; // business days left before the order deadline; negative = too late
};

export function checkDelivery(delaiJours: number, target: IsoDate, today: IsoDate = todayParis()): DeliveryCheck {
  const arrival = estimatedArrival(delaiJours, today);
  const deadline = latestOrderDate(delaiJours, target);
  let margin = 0;
  if (deadline >= today) {
    // Count business days between today and the deadline.
    let cur = today;
    while (cur < deadline) {
      cur = addBusinessDays(cur, 1);
      if (cur <= deadline) margin++;
    }
  } else {
    margin = -1;
  }
  return {
    date_arrivee_estimee: arrival,
    date_limite_commande: deadline,
    a_temps: arrival <= target,
    jours_de_marge: margin,
  };
}
