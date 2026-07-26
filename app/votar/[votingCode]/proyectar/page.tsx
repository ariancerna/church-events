import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";

import { PollProjector } from "@/components/poll-projector";
import { CHURCH_NAME } from "@/lib/branding";
import { getPollResults } from "@/lib/data";

type Props = { params: Promise<{ votingCode: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { votingCode } = await params;
  const poll = await getPollResults(votingCode);
  return {
    title: poll ? `Proyectar: ${poll.question} · ${CHURCH_NAME}` : "Proyectar",
    robots: { index: false, follow: false },
  };
}

/**
 * Pantalla para PROYECTAR durante el evento: QR gigante + marcador en vivo.
 *
 * Es pública igual que la de votar: el `votingCode` ya es el secreto, y así
 * quien maneja el proyector no necesita iniciar sesión.
 */
export default async function ProjectPollPage({ params }: Props) {
  const { votingCode } = await params;
  const poll = await getPollResults(votingCode);
  if (!poll) notFound();

  // La URL se arma con el host real de la petición, para que el QR funcione
  // igual en localhost, en la IP de la red local o en el dominio de producción.
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const protocol =
    headerList.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const voteUrl = `${protocol}://${host}/votar/${votingCode}`;

  // Alta corrección de errores: en una proyección el QR puede quedar con
  // reflejos o parcialmente tapado y aun así se escanea.
  const qrDataUrl = await QRCode.toDataURL(voteUrl, {
    margin: 1,
    width: 900,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#ffffff" },
  });

  return (
    <PollProjector
      votingCode={votingCode}
      qrDataUrl={qrDataUrl}
      voteUrl={voteUrl}
      initial={poll}
    />
  );
}
