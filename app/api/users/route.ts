import bcrypt from "bcryptjs";

import { HttpError, handleApi, requireUserManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { recordUserChange } from "@/lib/user-log";
import { parseBody, readJson, userCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  return handleApi(async () => {
    const actor = await requireUserManager();
    const data = parseBody(userCreateSchema, await readJson(request));

    const taken = await prisma.user.findUnique({
      where: { username: data.username },
      select: { id: true },
    });
    if (taken) throw new HttpError(409, "Ese nombre de usuario ya está en uso.");

    if (data.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: data.email },
        select: { id: true },
      });
      if (emailTaken) {
        throw new HttpError(409, "Ese correo ya está en uso por otro usuario.");
      }
    }

    const password = await bcrypt.hash(data.password, 12);

    // La cuenta y su línea de bitácora se guardan juntas o no se guarda
    // ninguna: una cuenta que aparece sin que conste quién la creó es
    // exactamente lo que esta bitácora existe para impedir.
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          username: data.username,
          email: data.email ?? null,
          password,
          role: data.role,
        },
        select: { id: true, name: true, username: true },
      });

      await recordUserChange(tx, {
        actor,
        target: created,
        action: "CREATE",
        change: { newRole: data.role, newActive: true },
      });

      return created;
    });

    return { id: user.id };
  });
}
