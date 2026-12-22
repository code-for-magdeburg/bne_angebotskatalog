import { useLocation } from 'react-router-dom';
import { Notice } from '../common/Notice';
import { formState } from './formState';

interface FormNoticesProps {
  /** Shown after the create form opened this edit form, e.g. that an image can be uploaded now. */
  created: string;
  /** The form holds the input from before the session expired. */
  restored: boolean;
}

/** What happened before: the input came back after a new login, the row was created, or saved and stayed. */
export const FormNotices = ({ created, restored }: FormNoticesProps) => {
  const flags = formState(useLocation().state);
  if (!restored && !flags.created && !flags.saved) return null;
  const text = flags.created
    ? created
    : flags.saved
      ? 'Die Änderungen sind gespeichert.'
      : 'Ihre Eingaben von vor der Anmeldung sind wieder da. Sie sind noch nicht gespeichert.';
  return (
    <div className="mb-6">
      <Notice>{text}</Notice>
    </div>
  );
};
