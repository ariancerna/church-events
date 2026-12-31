import { createServer, type IncomingMessage } from "http";
import type { AddressInfo } from "net";

/**
 * Un servicio S3 mínimo, en memoria, con el bucket en la ruta como el de
 * Supabase. Sirve para probar lib/storage.ts con el SDK de verdad: qué pide, a
 * qué dirección y con qué cabeceras. No comprueba las firmas.
 */
export type StoredObject = {
  body: Buffer;
  type?: string;
  cacheControl?: string;
  modified: Date;
};

const read = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

export async function startFakeS3(bucket: string) {
  const objects = new Map<string, StoredObject>();
  const requests: { method: string; path: string; headers: IncomingMessage["headers"] }[] = [];
  const root = `/storage/v1/s3/${bucket}`;

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://s3.local");
    const path = decodeURIComponent(url.pathname);
    const method = request.method ?? "GET";
    requests.push({ method, path, headers: request.headers });

    if (path.replace(/\/$/, "") === root && url.searchParams.has("list-type")) {
      const prefix = url.searchParams.get("prefix") ?? "";
      const items = [...objects]
        .filter(([key]) => key.startsWith(prefix))
        .map(
          ([key, o]) =>
            `<Contents><Key>${key}</Key><LastModified>${o.modified.toISOString()}</LastModified><Size>${o.body.length}</Size></Contents>`,
        );
      response.setHeader("content-type", "application/xml");
      response.end(`<ListBucketResult>${items.join("")}</ListBucketResult>`);
      return;
    }

    if (!path.startsWith(`${root}/`)) return void response.writeHead(400).end();
    const key = path.slice(root.length + 1);

    if (method === "PUT") {
      objects.set(key, {
        body: await read(request),
        type: request.headers["content-type"],
        cacheControl: request.headers["cache-control"],
        modified: new Date(),
      });
      return void response.writeHead(200).end();
    }
    if (method === "DELETE") {
      objects.delete(key);
      return void response.writeHead(204).end();
    }

    const object = objects.get(key);
    if (!object) return void response.writeHead(404).end();
    response.writeHead(200, {
      "content-length": object.body.length,
      "content-type": object.type ?? "application/octet-stream",
    });
    response.end(method === "HEAD" ? undefined : object.body);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    endpoint: `http://localhost:${port}/storage/v1/s3`,
    objects,
    requests,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
