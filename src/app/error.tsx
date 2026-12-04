"use client";

import { useEffect } from "react";

import { PageError } from "@/shared/ui/page-error";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <PageError />;
}
