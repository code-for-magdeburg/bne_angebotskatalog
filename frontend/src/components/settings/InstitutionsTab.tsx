import { IconPencil, IconPlus } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useInstitutions } from '../../hooks/useCatalog';
import { INSTITUTION_TYPE_LABELS } from '../../types';
import { ACTION_LINK } from '../catalog/EditActions';
import { ListStatus } from './ListStatus';
import { NAME_LINK, ROW } from './rows';

/** Redaktion: all institutions by name, with links to edit them and to add offers and agents. */
export const InstitutionsTab = () => {
  const { institutions, loading, error } = useInstitutions();
  const sorted = [...institutions].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <ListStatus loading={loading} error={error} errorTitle="Die Institutionen konnten nicht geladen werden.">
      {sorted.length === 0 ? (
        <p className="mt-4">Noch keine Institutionen.</p>
      ) : (
        <ul aria-label="Institutionen" className="mt-2">
          {sorted.map((institution) => (
            <li key={institution.id} className={ROW}>
              <span>
                <Link to={`/institutions/${institution.id}`} className={NAME_LINK}>
                  {institution.name}
                </Link>{' '}
                <span className="text-sm">({INSTITUTION_TYPE_LABELS[institution.institution_type]})</span>
              </span>
              <span className="flex flex-wrap gap-2" aria-label={`Aktionen für ${institution.name}`}>
                <Link to={`/institutions/${institution.id}/edit`} className={ACTION_LINK}>
                  <IconPencil size={16} aria-hidden="true" />
                  Bearbeiten
                </Link>
                <Link to={`/institutions/${institution.id}/offers/new`} className={ACTION_LINK}>
                  <IconPlus size={16} aria-hidden="true" />
                  Angebot
                </Link>
                <Link to={`/institutions/${institution.id}/agents/new`} className={ACTION_LINK}>
                  <IconPlus size={16} aria-hidden="true" />
                  Ansprechperson
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </ListStatus>
  );
};
