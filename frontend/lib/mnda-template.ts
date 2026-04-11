export type MndaParty = {
  company: string;
  signatoryName: string;
  title: string;
  address: string;
};

export type MndaInput = {
  party1: MndaParty;
  party2: MndaParty;
  purpose: string;
  effectiveDate: string;
  mndaTermYears: number;
  confidentialityTermYears: number;
  governingLawState: string;
  jurisdiction: string;
};

export type MndaSection = { heading: string; body: string[] };

function todayLocalIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const defaultMndaInput: MndaInput = {
  party1: { company: "", signatoryName: "", title: "", address: "" },
  party2: { company: "", signatoryName: "", title: "", address: "" },
  purpose:
    "Evaluating whether to enter into a business relationship with the other party.",
  effectiveDate: todayLocalIso(),
  mndaTermYears: 1,
  confidentialityTermYears: 1,
  governingLawState: "Delaware",
  jurisdiction: "New Castle County, Delaware",
};
