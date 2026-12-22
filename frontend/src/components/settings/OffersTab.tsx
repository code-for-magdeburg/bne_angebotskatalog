import { IconPencil } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useCatalog } from '../../hooks/useCatalog';
import { OFFER_TYPE_LABELS } from '../../types';
import { ACTION_LINK } from '../catalog/EditActions';
import { ListStatus } from './ListStatus';
import { NAME_LINK, ROW } from './rows';

/** Redaktion: all offers by name with their institution and a link to edit each. */
export const OffersTab = () => {
  const { offers, institutions, loading, error } = useCatalog();
  const sorted = [...offers].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const institutionNames = new Map(institutions.map((institution) => [institution.id, institution.name]));
  return (
    <ListStatus loading={loading} error={error} errorTitle="Die Angebote konnten nicht geladen werden.">
      {sorted.length === 0 ? (
        <p className="mt-4">Noch keine Angebote.</p>
      ) : (
        <ul aria-label="Angebote" className="mt-2">
          {sorted.map((offer) => (
            <li key={offer.id} className={ROW}>
              <span>
                <Link to={`/offers/${offer.id}`} className={NAME_LINK}>
                  {offer.name}
                </Link>{' '}
                <span className="text-sm">({OFFER_TYPE_LABELS[offer.offer_type]})</span>
                <span className="block text-sm">{institutionNames.get(offer.institution_id) ?? 'Unbekannte Institution'}</span>
              </span>
              <Link to={`/offers/${offer.id}/edit`} className={ACTION_LINK} aria-label={`${offer.name} bearbeiten`}>
                <IconPencil size={16} aria-hidden="true" />
                Bearbeiten
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ListStatus>
  );
};
