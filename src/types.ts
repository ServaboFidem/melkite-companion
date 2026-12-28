export type FastLevel = 'free' | 'fish' | 'wine-oil' | 'strict' | 'total';
export type Service = 'Orthros' | 'Epistle' | 'Gospel' | 'Noon' | 'Vespers';
export type Readings = Partial<Record<Service, string>>;

export type Day = {
  title: string;
  /** Other feasts and saints kept the same day. */
  also: string[];
  /** Great feasts and the other days the source sets in its feast style. */
  feast: boolean;
  holyDay: boolean;
  /** Given on Sundays only; the rest of the week follows its Sunday. */
  tone: number | null;
  fast: FastLevel;
  readings: Readings;
};

/** Keyed by ISO date, e.g. "2027-01-06". */
export type Calendar = Record<string, Day>;

export type Correction = {
  source: string;
  /** The imported values being replaced, so a re-import that changes them is noticed. */
  was: Partial<Day>;
  set: Partial<Day>;
};
export type Corrections = Record<string, Correction>;
