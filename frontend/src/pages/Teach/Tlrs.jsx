// Teacher TLRs (teaching and learning resources): teaching guides,
// syllabuses, learning materials and notes for the class being taught.
// The list is Files & Resources, narrowed to what a teacher teaches from.
import ResourcesIndex from '../Resources';
import TeacherClassBar from './TeacherClassBar';

export default function TeacherTlrs() {
  return (
    <ResourcesIndex
      mode="files"
      tlr
      header={<TeacherClassBar emoji="📚" title="TLRs" subtitle="Teaching guides, syllabuses and learning materials for your class." />}
    />
  );
}
