import { Mosaic, Section } from './ui';

const Header = ({ title }: { title: string }) => <><header class="plain-header"><h1>{title}</h1></header><Mosaic /></>;

const List = ({ items }: { items: [string, string][] }) => (
  <ul class="card pending">{items.map(([name, note]) => <li key={name}><strong>{name}</strong><span>{note}</span></li>)}</ul>
);

/** Nothing here opens until the chancery approves the texts. */
export const PrayersScreen = () => (
  <>
    <Header title="Prayers and Rites" />
    <main>
      <p class="card notice">These will be added once the approved translations are available.</p>
      <Section title="Services"><List items={[['Divine Liturgy', 'Saint John Chrysostom'], ['Orthros', 'Morning prayer'], ['Vespers', 'Evening prayer']]} /></Section>
      <Section title="Rites"><List items={[['Baptism', "With the sponsors' parts"], ['Funeral', 'At the wake and the cemetery'], ['Crowning, Churching, Memorial', 'Later']]} /></Section>
    </main>
  </>
);

export const ParishesScreen = () => (
  <>
    <Header title="Parishes" />
    <main><p class="card notice">Parishes will appear here as each one confirms its details.</p></main>
  </>
);
