import { cookies } from "next/headers";
import { LIST_COOKIE, type ListView } from "./list-view-cookie";

/** The list view this browser picked; tables unless tiles were chosen. */
export async function listView(): Promise<ListView> {
  return (await cookies()).get(LIST_COOKIE)?.value === "tiles" ? "tiles" : "table";
}
