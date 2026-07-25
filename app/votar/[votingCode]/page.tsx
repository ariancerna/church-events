import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PublicShell } from "@/components/public-shell";
import { VotingBoard } from "@/components/voting-board";
import { CHURCH_NAME } from "@/lib/branding";
import { getPollResults } from "@/lib/data";

type Props = { params: Promise<{ votingCode: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { votingCode } = await params;
  const poll = await getPollResults(votingCode);
  return {
    title: poll ? `${poll.question} · ${CHURCH_NAME}` : "Votación",
    robots: { index: false, follow: false },
  };
}

/**
 * Página PÚBLICA de la encuesta de predicción.
 * Solo muestra la pregunta y el marcador; nunca pagos ni integrantes.
 */
export default async function VotingPage({ params }: Props) {
  const { votingCode } = await params;
  const poll = await getPollResults(votingCode);
  if (!poll) notFound();

  return (
    <PublicShell title={poll.question} subtitle={poll.eventName}>
      <VotingBoard votingCode={votingCode} initial={poll} />
    </PublicShell>
  );
}
