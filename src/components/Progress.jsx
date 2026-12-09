const STEPS = [
  {
    id: 'reading',
    title: 'Reading the file',
    short: 'Reading the file',
    detail: 'Opening the file, working out the delimiter and whether the first row is a header.'
  },
  {
    id: 'cleaning',
    title: 'Cleaning the file',
    short: 'Cleaning the file',
    detail: 'Trimming spaces, settling dates and numbers, then profiling every column.'
  }
];

export default function Progress({ stage, fileName }) {
  const current = Math.max(0, STEPS.findIndex((step) => step.id === stage));
  return (
    <section className="progress" aria-live="polite">
      <div className="progress-inner">
        <p className="progress-file">{fileName}</p>
        <h2>{STEPS[current].title}</h2>
        <p className="muted">{STEPS[current].detail}</p>
        <ol className="progress-steps">
          {STEPS.map((step, index) => (
            <li
              key={step.id}
              className={index < current ? 'done' : index === current ? 'active' : 'pending'}
            >
              <span className="dot" aria-hidden="true" />
              {step.short}
            </li>
          ))}
        </ol>
        <div className="progress-bar" aria-hidden="true">
          <span className={stage} />
        </div>
      </div>
    </section>
  );
}
