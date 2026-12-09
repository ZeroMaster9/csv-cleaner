import { REPORT_FORM_URL } from '../lib/links.js';

// A way out for anyone who hits a problem: a hosted form that asks for what
// went wrong, a screenshot of it and an email to reply to. It opens in a new
// tab, so the page and the file in it are left alone.
export default function ReportProblem() {
  return (
    <section className="report-box" aria-labelledby="report-heading">
      <div className="report-copy">
        <h2 id="report-heading">Something wrong?</h2>
        <p className="muted">
          A file that would not load, a column that came out wrong, anything that looked off. Tell us what
          happened and attach a screenshot of it.
        </p>
      </div>
      {REPORT_FORM_URL ? (
        <a className="btn" href={REPORT_FORM_URL} target="_blank" rel="noreferrer">
          Report a problem
        </a>
      ) : (
        <button className="btn" type="button" disabled>
          Report a problem
        </button>
      )}
    </section>
  );
}
