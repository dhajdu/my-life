import { LiveTravel } from "@/travel/views";

// /travel/upcoming: the next trip as a boarding pass, then later trips.
export default function TravelUpcomingScreen() {
  return <LiveTravel mode="upcoming" />;
}
