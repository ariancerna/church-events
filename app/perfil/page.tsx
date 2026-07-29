import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ProfileForm } from "@/components/profile-form";
import { PageHeader } from "@/components/ui";
import { CHURCH_NAME } from "@/lib/branding";
import { getProfile } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { getPageUser } from "@/lib/page-guards";
import { ROLE_LABEL } from "@/lib/permissions";

export const metadata: Metadata = { title: `Mi perfil · ${CHURCH_NAME}` };

export default async function ProfilePage() {
  const user = await getPageUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/login");

  return (
    <>
      <PageHeader
        title="Mi perfil"
        subtitle="Cambia tus datos de acceso. Solo tú ves esta página."
      />

      <div className="max-w-lg space-y-6">
        <div className="card p-4 text-sm text-muted">
          Entraste como{" "}
          <span className="font-semibold text-fg">
            {ROLE_LABEL[profile.role]}
          </span>
          . Tu cuenta existe desde el {formatDate(profile.createdAt)}.
          <p className="mt-1.5">
            El rol solo lo cambia el administrador: no aparece aquí a propósito.
          </p>
        </div>

        <ProfileForm
          profile={{
            name: profile.name,
            username: profile.username,
            email: profile.email,
          }}
        />
      </div>
    </>
  );
}
