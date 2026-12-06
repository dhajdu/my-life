import { Redirect } from "expo-router";
import { today } from "@/lib/dates";

// /journal opens today's page, as /life/journal does on the web.
export default function JournalIndex() {
  return <Redirect href={`/journal/${today()}`} />;
}
