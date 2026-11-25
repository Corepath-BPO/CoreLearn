import type { Metadata } from "next";

import { ConsolePeople } from "@/features/console/console-people";

export const metadata: Metadata = { title: "People" };

export default function ConsolePeoplePage() {
  return <ConsolePeople />;
}
