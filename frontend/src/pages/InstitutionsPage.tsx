import { PageTopBar } from '../components/catalog/PageTopBar';
import { InstitutionGrid } from '../components/catalog/InstitutionGrid';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { Page } from '../components/layout/Page';
import { Loading } from '../components/loading/Loading';
import { useCatalog } from '../hooks/useCatalog';

/** `/institutions` ("Stöbern"): all institutions. */
const InstitutionsPage = () => {
  const { institutions, offers, error, loading } = useCatalog();

  return (
    <Page title="Institutionen – BNE Angebotskatalog">
      <PageTopBar backTo="/" backLabel="Zur Suche" />
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorMessage message={error} />
      ) : (
        <InstitutionGrid institutions={institutions} offers={offers} />
      )}
    </Page>
  );
};

export default InstitutionsPage;
