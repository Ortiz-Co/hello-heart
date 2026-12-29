import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireFullAdmin } from "@/lib/auth-middleware";
import { isDuplicate, row, rows, tx, type Client } from "@/lib/db.server";
import { currentMember, isOwner, type Member } from "@/lib/session.server";

export type Person = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  is_full_admin: boolean;
  is_active: boolean;
  has_signed_in: boolean;
  client_ids: string[];
  /** Set in the site's settings, so it can't be changed on the Users page. */
  is_owner: boolean;
};

/** The signed-in person, or null when nobody is signed in. */
export const getMe = createServerFn({ method: "GET" }).handler(
  async (): Promise<Member | null> => currentMember(getRequest()),
);

export const listPeople = createServerFn({ method: "GET" })
  .middleware([requireFullAdmin])
  .handler(async (): Promise<Person[]> => {
    const people = await rows(
      `select m.id, m.email, m.first_name, m.last_name, m.is_full_admin, m.is_active,
              m.entra_oid is not null as has_signed_in,
              (select coalesce(json_agg(client_id), '[]') from member_clients where member_id = m.id) as client_ids
         from members m order by m.is_active desc, m.first_name, m.email`,
    );
    return people.map((p) => {
      const owner = isOwner(p.email);
      return { ...p, is_owner: owner, is_full_admin: owner || p.is_full_admin, is_active: owner || p.is_active };
    });
  });

const access = {
  is_full_admin: z.boolean(),
  client_ids: z.array(z.string().uuid()).max(100),
};
const picked = (d: { is_full_admin: boolean; client_ids: string[] }) =>
  d.is_full_admin || d.client_ids.length > 0;
const pickOne = { message: "Choose at least one company" };

async function setCompanies(c: Client, memberId: string, clientIds: string[]) {
  await c.query("delete from member_clients where member_id = $1", [memberId]);
  await c.query(
    "insert into member_clients (member_id, client_id) select $1, unnest($2::uuid[]) on conflict do nothing",
    [memberId, clientIds],
  );
}

export const addPerson = createServerFn({ method: "POST" })
  .middleware([requireFullAdmin])
  .inputValidator((d: unknown) =>
    z
      .object({
        first_name: z.string().trim().min(1, "First name is required").max(60),
        last_name: z.string().trim().max(60),
        email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid work email").max(200)),
        ...access,
      })
      .refine(picked, pickOne)
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      await tx(async (c) => {
        const { rows: added } = await c.query(
          "insert into members (email, first_name, last_name, is_full_admin) values ($1, $2, $3, $4) returning id",
          [data.email, data.first_name, data.last_name, data.is_full_admin],
        );
        await setCompanies(c, added[0].id, data.is_full_admin ? [] : data.client_ids);
      });
    } catch (error) {
      throw isDuplicate(error) ? new Error("That email is already added") : error;
    }
    return { ok: true };
  });

export const setPersonAccess = createServerFn({ method: "POST" })
  .middleware([requireFullAdmin])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), is_active: z.boolean(), ...access }).refine(picked, pickOne).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.id === context.member.id) throw new Error("You can't change your own access");
    const person = await row("select email from members where id = $1", [data.id]);
    if (!person) throw new Error("That person no longer exists.");
    if (isOwner(person.email)) throw new Error("This person's access is set in the site's settings.");
    await tx(async (c) => {
      await c.query("update members set is_full_admin = $2, is_active = $3 where id = $1", [
        data.id,
        data.is_full_admin,
        data.is_active,
      ]);
      await setCompanies(c, data.id, data.is_full_admin ? [] : data.client_ids);
    });
    return { ok: true };
  });
