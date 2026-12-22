import type { ReactNode } from 'react';
import { ErrorMessage } from '../common/ErrorMessage';
import { Loading } from '../loading/Loading';

interface ListStatusProps {
  loading: boolean;
  /** German message */
  error: string | null;
  errorTitle: string;
  /** The list, once it is there. */
  children: ReactNode;
}

/** A tab's list, or why it isn't there. */
export const ListStatus = ({ loading, error, errorTitle, children }: ListStatusProps) => {
  if (error !== null) return <ErrorMessage title={errorTitle} message={error} />;
  return loading ? <Loading /> : children;
};
