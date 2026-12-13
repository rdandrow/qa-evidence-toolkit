import { useReportStore } from '../store/report'
import { startReportFromComparison } from '../store/reportActions'
import { Button } from './Button'

/**
 * Takes the comparison to Report: as a new report, or into the one already started, whose
 * screenshots it replaces and whose writing it keeps.
 */
export function StartReportButton() {
  const started = useReportStore((state) => state.draft !== null)
  return (
    <Button
      onClick={() => void startReportFromComparison()}
      title={
        started
          ? 'Put this comparison in the report, in place of its screenshots'
          : 'Start a report with these screenshots and the annotated image'
      }
    >
      {started ? 'Update report' : 'Start report'}
    </Button>
  )
}
