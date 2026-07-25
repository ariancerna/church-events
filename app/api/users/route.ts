import bcrypt from "bcryptjs";

import { HttpError, handleApi, requireUserManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { parseBody, readJson, userCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireUserManager();
    const data = parseBody(userCreateSchema, await readJson(request));

    const taken = await prisma.user.findUnique({
      where: { username: data.username },
      select: { id: true },
    });
    if (taken) throw new HttpError(409, "Ese nombre de usuario ya está en uso.");

    const user = await prisma.user.create({
      data: {
        name: data.name,
        username: data.username,
        password: await bcrypt.hash(data.password, 12),
        role: data.role,
      },
      select: { id: true },
    });

    return { id: user.id };
  });
}
