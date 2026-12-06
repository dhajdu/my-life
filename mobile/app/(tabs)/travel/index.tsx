import { LiveTravel } from "@/travel/views";

// /travel: today when a trip is underway, otherwise what is next (as on the web).
export default function TravelScreen() {
  return <LiveTravel mode="auto" />;
}
