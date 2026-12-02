"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { CompanionAvatar } from "@/entities/companion";
import { people as demoPeople } from "@/entities/social";
import { request } from "@/shared/api/request";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { TextField } from "@/shared/ui/text-field";

type Found = { id: string; name: string; typeId: string | null };

const demoTypes: Record<string, string> = { marina: "t1", igor: "t3" };

/** Ждём паузу в наборе, чтобы не спрашивать сервер на каждую букву. */
const DEBOUNCE_MS = 300;

/** «Найти по имени»: кружок и имя, нажатие открывает профиль человека. */
export function PeopleSearch({ demo }: { demo: boolean }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = query.trim();

  useEffect(() => {
    if (text === "") return;
    const timer = setTimeout(() => {
      if (demo) {
        const lower = text.toLocaleLowerCase("ru");
        setFound(
          demoPeople
            .filter((person) => person.name.toLocaleLowerCase("ru").includes(lower))
            .map((person) => ({ id: person.id, name: person.name, typeId: demoTypes[person.id] ?? null })),
        );
        return;
      }
      request<{ people: Found[] }>(`/api/people?q=${encodeURIComponent(text)}`)
        .then((result) => {
          setError(null);
          setFound(result.people);
        })
        .catch((reason: Error) => setError(reason.message));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, demo]);

  const shown = text === "" ? null : found;

  return (
    <div className="space-y-3">
      <TextField
        id="people-search"
        label="Найти по имени"
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {text !== "" && error && (
        <p role="alert" className="type-caption text-destructive">
          {typograph(error)}
        </p>
      )}
      {shown && shown.length === 0 && <p className="type-secondary text-muted-foreground">Никого не нашли.</p>}
      {shown && shown.length > 0 && (
        <ul aria-label="Найденные люди" className="space-y-1">
          {shown.map((person) => (
            <li key={person.id}>
              <Link href={`${routes.person}/${person.id}`} className="flex min-h-14 items-center gap-3 rounded-2xl py-1">
                <CompanionAvatar name={person.name} typeId={person.typeId} className="size-11" />
                <span className="min-w-0 truncate type-block">{person.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
