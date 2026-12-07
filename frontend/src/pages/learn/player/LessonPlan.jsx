import { useMemo } from 'react';
import { FiArrowLeft, FiDownload, FiPrinter } from 'react-icons/fi';
import { getClassLabel } from '../../../constants/education';
import { buildLessonPlan, planFileName } from './lessonPlanModel';
import { downloadBlob, lessonPlanDocx, printLessonPlan } from './lessonPlanExport';

// The lesson plan in the layout Ghanaian teachers use: header fields, then
// the Starter / Main / Plenary table. Downloads as Word (editable) or PDF.
export default function LessonPlan({ lesson, lessonNumber, subjectName, onClose }) {
  const classCode = String(lesson?.metadata?.class_level_code || lesson?.class_level_code || '').toUpperCase();
  const plan = useMemo(
    () => buildLessonPlan(lesson, { lessonNumber, subjectName, className: getClassLabel(classCode) || classCode }),
    [lesson, lessonNumber, subjectName, classCode],
  );
  const fileName = planFileName(plan, plan.header);
  const list = (items) => items.length ? <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul> : <span className="lp-plan__blank" />;

  return <section className="lp-page lp-plan" aria-label="Lesson plan">
    <div className="lp-plan__bar">
      <button type="button" className="lp-tool" onClick={onClose} aria-label="Back to lesson"><FiArrowLeft aria-hidden="true" /> Back<span className="lp-plan__wide"> to lesson</span></button>
      <div className="lp-plan__downloads">
        <button type="button" className="lp-tool" onClick={() => downloadBlob(lessonPlanDocx(plan), `${fileName}.docx`)} aria-label="Download as Word"><FiDownload aria-hidden="true" /> Word</button>
        <button type="button" className="lp-tool" onClick={() => printLessonPlan(plan, fileName)} aria-label="Download as PDF or print"><FiPrinter aria-hidden="true" /> PDF<span className="lp-plan__wide"> / Print</span></button>
      </div>
    </div>
    <p className="lp-kicker">For teachers and parents</p>
    <h2>Lesson plan</h2>
    <h3>{plan.title}</h3>
    {!plan.scheduleVerified && <p className="lp-plan__note">Week ending, day and class size are left blank for you to fill in. The Word file can be edited.</p>}

    <table className="lp-plan__table lp-plan__header">
      <tbody>
        {Array.from({ length: Math.ceil(plan.header.length / 2) }, (_, row) => (
          <tr key={row}>
            {plan.header.slice(row * 2, row * 2 + 2).map(([label, value]) => (
              <td key={label}><b>{label}:</b> {value || <span className="lp-plan__blank" />}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>

    <table className="lp-plan__table lp-plan__details">
      <tbody>
        <tr><th scope="row">Performance indicator</th><td>{list(plan.performanceIndicator)}</td></tr>
        <tr><th scope="row">Core competencies</th><td>{list(plan.competencies)}</td></tr>
        <tr><th scope="row">Key words</th><td>{plan.keyWords.length ? plan.keyWords.join(', ') : <span className="lp-plan__blank" />}</td></tr>
        <tr><th scope="row">Teaching / learning resources</th><td>{list(plan.resources)}</td></tr>
        {plan.references.length > 0 && <tr><th scope="row">References</th><td><ul>{plan.references.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a></li>)}</ul></td></tr>}
      </tbody>
    </table>

    <div className="lp-plan__scroll">
      <table className="lp-plan__table lp-plan__phases">
        <thead><tr><th scope="col">Phase / Duration</th><th scope="col">Learner activities</th><th scope="col">Resources</th></tr></thead>
        <tbody>
          {plan.phases.map((phase) => (
            <tr key={phase.name}>
              <th scope="row"><b>{phase.name}</b><span>{phase.minutes} minutes</span><small>{phase.purpose}</small></th>
              <td>{list(phase.activities)}</td>
              <td>{phase.resources.length ? list(phase.resources) : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>;
}
