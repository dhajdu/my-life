import { readingFor } from '@/lib/life/shared/readings';

// Two short passages for the day: an idea about power and a true dog story.
export function DailyReading({ date }: { date: string }) {
  const reading = readingFor(date);
  if (!reading) return null;
  const { law, power, dog } = reading;
  return (
    <div className="life-today-two">
      <section className="life-card life-read">
        <p className="life-read-kind">Power · Law {law}</p>
        <h2>{power.title}</h2>
        {power.body.map((p) => <p key={p}>{p}</p>)}
        <p className="life-read-try">{power.tryIt}</p>
      </section>
      <section className="life-card life-read is-dog">
        <p className="life-read-kind">The dog did that</p>
        <h2>{dog.title}</h2>
        {dog.body.map((p) => <p key={p}>{p}</p>)}
        <p className="life-read-source">
          True story, {dog.year}. <a href={dog.url} target="_blank" rel="noopener noreferrer">Read it at {dog.source}</a>
        </p>
      </section>
    </div>
  );
}
