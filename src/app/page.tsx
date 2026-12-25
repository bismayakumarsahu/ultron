import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth/session";
import { UltronShell } from "@/components/UltronShell";

export default async function HomePage() {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }
  return <UltronShell />;
}
