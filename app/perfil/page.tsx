import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";

import { signOutAction } from "@/app/actions/auth";
import { Page } from "@/components/page";
import { ProfileForm } from "@/components/profile-form";
import { ThemePicker } from "@/components/theme-toggle";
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
    <Page
      title={profile.name}
      meta={`${ROLE_LABEL[profile.role]} · desde el ${formatDate(profile.createdAt)}`}
      actions={
        <form action={signOutAction}>
          <button type="submit" className="btn-secondary">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Cerrar sesión
          </button>
        </form>
      }
    >
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ProfileForm
          profile={{
            name: profile.name,
            username: profile.username,
            email: profile.email,
          }}
        />

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 text-lg font-bold">Tonalidad</h2>
            <ThemePicker />
            <p className="mt-3 text-sm text-muted">
              En automático sigue la de tu celular o computadora.
            </p>
          </section>
          <p className="px-1 text-sm text-muted">
            Solo tú ves esta página. El rol no aparece para cambiarlo porque eso lo
            decide el administrador.
          </p>
        </div>
      </div>
    </Page>
  );
}
