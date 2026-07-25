import { redirect } from "next/navigation";

import { getPageUser } from "@/lib/page-guards";
import { dashboardPath } from "@/lib/permissions";

/** La raíz solo reparte a cada rol su panel (el middleware ya hace lo mismo). */
export default async function HomePage() {
  const user = await getPageUser();
  redirect(dashboardPath(user.role));
}
