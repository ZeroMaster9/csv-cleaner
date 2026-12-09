// Everything a first-time visitor needs to know, in plain language: what the
// tool is for, the four steps to use it, the full list of what it cleans, what
// comes back, and what it refuses to do. It sits under the dropzone on the
// empty page and stays below the results once a file is loaded.

const STEPS = [
  {
    title: 'Load the file',
    body: (
      <>
        Drag a CSV anywhere on this page, press <strong>Choose a file</strong>, paste the text, or press{' '}
        <strong>Load the sample file</strong> to try it on a messy file first. Comma, semicolon, tab or pipe
        separated, up to 25 MB.
      </>
    )
  },
  {
    title: 'Look at the top of the results',
    body: (
      <>
        Rows in, rows out, cells changed, missing cells, and how many values need a look. The{' '}
        <strong>Quality report</strong> tab lists each fix column by column, with an example of the before and
        after.
      </>
    )
  },
  {
    title: 'Change anything else you want',
    body: (
      <>
        The boxes under the results handle empty cells, splitting or joining columns, filtering, sorting and a
        second file. Each one has its own <strong>Apply</strong>: picking a column changes nothing until you
        press it, and <strong>Reset</strong> puts it back.
      </>
    )
  },
  {
    title: 'Take the file away',
    body: (
      <>
        <strong>Download cleaned CSV</strong> gives you the file with the rows and columns on screen.{' '}
        <strong>Download summary</strong> gives a plain text list of every change, and{' '}
        <strong>Copy summary</strong> puts that text on your clipboard.
      </>
    )
  }
];

const CLEANS = [
  {
    title: 'Reads the file the way it really is',
    body: (
      <>
        Works out whether the columns are split by commas, semicolons, tabs or pipes, whether the first row is a
        header, and whether there is a byte order mark at the start. Quoted fields, commas inside a field and line
        breaks inside a cell are read as one value, so a name with a comma in it does not shift the rest of the
        row.
      </>
    )
  },
  {
    title: 'Column names',
    body: (
      <>
        A file with no header row gets names added, an empty header cell becomes <code>Column 4</code>, and two
        columns with the same name get a number added, so every column has something to point at.
      </>
    )
  },
  {
    title: 'Spaces and hidden characters',
    body: (
      <>
        Leading, trailing and doubled spaces go, including the non-breaking spaces that come in from web forms.
        Zero-width and stray control characters are removed, and text is normalised so two values that look the
        same really are the same.
      </>
    )
  },
  {
    title: 'Empty cells and placeholders',
    body: (
      <>
        N/A, null, nil, none, TBD, unknown, a lone dash or a question mark become empty cells, so a column of
        numbers does not quietly turn into text. For each column with empty cells you choose to keep them, fill them with a value
        you type, or drop those rows. Nothing is dropped until you press Apply.
      </>
    )
  },
  {
    title: 'Dates',
    body: (
      <>
        Dates written as 12/01/2026, 1 Dec 2026, Dec 1, 2026 or 2026-12-01 all come out as{' '}
        <code>2026-12-01</code>. When the day and the month could go either way, the column's other dates
        decide. If they still do not, the cell is left alone and flagged.
      </>
    )
  },
  {
    title: 'Numbers and money',
    body: (
      <>
        <code>EGP 1,299.00</code> becomes <code>1299</code>. Currency symbols (EGP, USD, SAR, AED, EUR, GBP, $,
        €, £), thousands separators, spaces and the brackets people use for negatives are stripped. Every digit
        after the decimal point is kept and nothing is rounded, so 0.0255 stays 0.0255. A trailing .00 goes, so
        480.00 reads as 480.
      </>
    )
  },
  {
    title: 'Duplicate rows',
    body: (
      <>
        Identical rows are dropped and the first one is kept. You can also pick one column, an email or an order
        number, and drop the rows that repeat it.
      </>
    )
  },
  {
    title: 'The same value written different ways',
    body: (
      <>
        Cairo, cairo and CAIRO become one spelling: the one the file uses most. A short form becomes its full
        value when only one value in the column can be it, M next to Male. When two could be it, A next to Active
        and Archived, the cell is left alone and flagged.
      </>
    )
  },
  {
    title: 'Columns: split one, join two',
    body: (
      <>
        Split a column on a space, a comma, a dash or a separator you type, so a full name becomes a first name
        and a last name. Or join two columns into one new one. The new columns come with the file you download.
      </>
    )
  },
  {
    title: 'Rows: sort and filter',
    body: (
      <>
        Sort by any column, read as numbers or as letters, up or down. Filter to keep only the rows that match
        one condition: is, is not, contains, does not contain, is empty, is not empty, is more than, is less than,
        is before, is after. A cell that cannot be read as a number or a date is never forced to one side: it is
        left out and counted with the values that stopped it.
      </>
    )
  },
  {
    title: 'Rows that do not line up',
    body: (
      <>
        A row with fewer cells than the header is padded so nothing shifts sideways, and every row that was out of
        line is listed in the report with the number of cells it had.
      </>
    )
  },
  {
    title: 'A second file',
    body: (
      <>
        Stack another CSV's rows under this one, with the columns lined up by name, or join it on a column both
        files share so its extra columns land on the rows that match. The second file is cleaned the same way
        first.
      </>
    )
  }
];

const BACK = [
  {
    title: 'The cleaned CSV',
    body: (
      <>
        The same file with the problems fixed: same columns, same rows unless you chose to drop some, in the
        order on screen. The name gets <code>-cleaned</code> added.
      </>
    )
  },
  {
    title: 'A quality report',
    body: (
      <>
        Rows in and out, duplicates removed, missing cells per column, types that changed, and an example of each
        change with the before and the after. Every count is per column.
      </>
    )
  },
  {
    title: 'A profile of the data',
    body: (
      <>
        What each column holds, how its values are spread, the values that repeat, where cells are missing,
        outliers (flagged, never deleted), and a ranked list of the issues that would hurt an analysis most.
      </>
    )
  },
  {
    title: 'A written summary',
    body: (
      <>
        A plain text list of every change, ready to paste into a message or hand to whoever asked for the file.
        Download it or copy it.
      </>
    )
  }
];

export default function Explainer() {
  return (
    <>
      <section className="explainer" aria-labelledby="how-heading">
        <h2 id="how-heading">How to use it</h2>
        <p className="explainer-lead">
          Four steps, and nothing happens to your data until you download it. The file is read in this tab and
          never sent anywhere.
        </p>
        <ol className="how-steps">
          {STEPS.map((step, index) => (
            <li className="how-step" key={step.title}>
              <span className="how-step-num" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="explainer" aria-labelledby="cleans-heading">
        <h2 id="cleans-heading">Everything it cleans</h2>
        <p className="explainer-lead">
          The full list, so you know what to expect before you drop a file in. Every change is counted per column
          and shown in the report.
        </p>
        <div className="explainer-grid">
          {CLEANS.map((item) => (
            <article className="explainer-card" key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="explainer" aria-labelledby="back-heading">
        <h2 id="back-heading">What you get back</h2>
        <div className="explainer-grid pair">
          {BACK.map((item) => (
            <article className="explainer-card" key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
        <p className="explainer-foot">
          Split or joined columns, and a second file, get their own download button. The first download always
          stays the cleaned file on its own.
        </p>
      </section>

      <section className="explainer" aria-labelledby="not-heading">
        <h2 id="not-heading">What it will not do</h2>
        <ul className="explainer-grid will-not">
          <li>
            <strong>It will not guess.</strong> An impossible date such as 31/02/2026, text sitting
            in a column of numbers, a short form that could mean two things: those cells are left exactly as they
            were and listed with the reason, so you decide.
          </li>
          <li>
            <strong>It will not upload your file.</strong> Everything runs in this tab. There is no server, no
            account and no copy kept anywhere, and closing the tab ends it.
          </li>
          <li>
            <strong>It will not take a file over 25 MB.</strong> This is meant for files a person can open and
            look at, not for a whole database dump.
          </li>
        </ul>
      </section>
    </>
  );
}
