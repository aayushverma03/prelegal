"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  defaultMndaInput,
  type MndaInput,
  type MndaParty,
  type MndaSection,
} from "@/lib/mnda-template";
import { downloadMndaPdf } from "@/lib/pdf";
import { api } from "@/lib/api";

type PartyKey = "party1" | "party2";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500";

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function parsePositiveInt(value: string, fallback: number): number {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export default function CreatorPage() {
  const router = useRouter();
  const [input, setInput] = useState<MndaInput>(defaultMndaInput);
  const [sections, setSections] = useState<MndaSection[]>([]);
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api
      .me()
      .then((u) => setEmail(u.email))
      .catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => {
    if (!email) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      api
        .buildMnda(input)
        .then((r) => {
          setSections(r.sections);
          setError(null);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Build failed"));
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [input, email]);

  const updateField = <K extends keyof MndaInput>(key: K, value: MndaInput[K]) =>
    setInput((prev) => ({ ...prev, [key]: value }));

  const updateParty = (party: PartyKey, field: keyof MndaParty, value: string) =>
    setInput((prev) => ({ ...prev, [party]: { ...prev[party], [field]: value } }));

  const handleDownload = () => {
    if (sections.length === 0) return;
    const slug =
      slugify([input.party1.company, input.party2.company].filter(Boolean).join("-")) ||
      "mutual-nda";
    downloadMndaPdf(sections, `${slug}-mnda.pdf`);
  };

  const handleLogout = async () => {
    await api.logout();
    router.replace("/login");
  };

  if (!email) {
    return <main className="p-8 text-sm text-slate-600">Loading...</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Prelegal · Mutual NDA Creator
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Fill in the details below to generate a Mutual Non-Disclosure Agreement
              based on the Common Paper MNDA (CC BY 4.0).
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span>{email}</span>
            <button
              onClick={handleLogout}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-800 hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleDownload();
          }}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <PartyFieldset
            legend="Party 1"
            party={input.party1}
            onChange={(field, value) => updateParty("party1", field, value)}
          />
          <PartyFieldset
            legend="Party 2"
            party={input.party2}
            onChange={(field, value) => updateParty("party2", field, value)}
          />

          <div>
            <Label htmlFor="purpose">Purpose</Label>
            <textarea
              id="purpose"
              required
              rows={3}
              value={input.purpose}
              onChange={(e) => updateField("purpose", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="effectiveDate">Effective Date</Label>
              <input
                id="effectiveDate"
                type="date"
                required
                value={input.effectiveDate}
                onChange={(e) => updateField("effectiveDate", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <Label htmlFor="mndaTerm">MNDA Term (years)</Label>
              <input
                id="mndaTerm"
                type="number"
                min={1}
                max={50}
                required
                value={input.mndaTermYears}
                onChange={(e) =>
                  updateField("mndaTermYears", parsePositiveInt(e.target.value, 1))
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <Label htmlFor="confTerm">Confidentiality Term (years)</Label>
              <input
                id="confTerm"
                type="number"
                min={1}
                max={50}
                required
                value={input.confidentialityTermYears}
                onChange={(e) =>
                  updateField(
                    "confidentialityTermYears",
                    parsePositiveInt(e.target.value, 1),
                  )
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <Label htmlFor="governingLaw">Governing Law (state)</Label>
              <input
                id="governingLaw"
                type="text"
                required
                value={input.governingLawState}
                onChange={(e) => updateField("governingLawState", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="jurisdiction">Jurisdiction</Label>
            <input
              id="jurisdiction"
              type="text"
              required
              placeholder="e.g., New Castle County, Delaware"
              value={input.jurisdiction}
              onChange={(e) => updateField("jurisdiction", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={sections.length === 0}
            className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            Download PDF
          </button>
        </form>

        <section
          aria-label="MNDA preview"
          className="max-h-[calc(100vh-8rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-8 text-sm leading-relaxed shadow-sm"
        >
          {sections.map((section, idx) => (
            <div key={section.heading} className={idx === 0 ? "" : "mt-5"}>
              <h2
                className={
                  idx === 0
                    ? "text-xl font-semibold text-slate-900"
                    : "text-base font-semibold text-slate-900"
                }
              >
                {section.heading}
              </h2>
              {section.body.map((p, i) => (
                <p key={i} className="mt-2 whitespace-pre-wrap text-slate-700">
                  {p}
                </p>
              ))}
            </div>
          ))}
        </section>
      </div>

      <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-slate-500">
        Based on the Common Paper Mutual NDA Version 1.0, licensed under{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          className="underline hover:text-slate-700"
          rel="noopener noreferrer"
          target="_blank"
        >
          CC BY 4.0
        </a>
        . Not legal advice.
      </footer>
    </main>
  );
}

function Label({
  htmlFor,
  children,
}: {
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-800">
      {children}
    </label>
  );
}

function PartyFieldset({
  legend,
  party,
  onChange,
}: {
  legend: string;
  party: MndaParty;
  onChange: (field: keyof MndaParty, value: string) => void;
}) {
  const idPrefix = slugify(legend);
  return (
    <fieldset className="rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor={`${idPrefix}-company`}>Company / Entity name</Label>
          <input
            id={`${idPrefix}-company`}
            type="text"
            required
            value={party.company}
            onChange={(e) => onChange("company", e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-name`}>Signatory name</Label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            required
            value={party.signatoryName}
            onChange={(e) => onChange("signatoryName", e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-title`}>Title</Label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            required
            value={party.title}
            onChange={(e) => onChange("title", e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor={`${idPrefix}-address`}>Notice address</Label>
          <input
            id={`${idPrefix}-address`}
            type="text"
            required
            value={party.address}
            onChange={(e) => onChange("address", e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>
    </fieldset>
  );
}
