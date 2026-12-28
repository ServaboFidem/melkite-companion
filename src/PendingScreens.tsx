import { Chevron, Mosaic, Section } from './ui';

const Header = ({ title }: { title: string }) => <><header class="plain-header"><h1>{title}</h1></header><Mosaic /></>;

const List = ({ items }: { items: [string, string][] }) => (
  <ul class="card pending">{items.map(([name, note]) => <li key={name}><strong>{name}</strong><span>{note}</span></li>)}</ul>
);

/** Only the Divine Liturgy opens so far; the rest wait on approved texts. */
export const PrayersScreen = () => (
  <>
    <Header title="Prayers and Rites" />
    <main>
      <Section title="Services">
        <a class="card open" href="#/prayers/divine-liturgy"><span><strong>Divine Liturgy</strong><span>Saint John Chrysostom</span></span><Chevron /></a>
      </Section>
      <Section title="Still to come"><List items={[['Orthros', 'Morning prayer'], ['Vespers', 'Evening prayer'], ['Baptism', "With the sponsors' parts"], ['Funeral', 'At the wake and the cemetery'], ['Crowning, Churching, Memorial', 'Later']]} /></Section>
    </main>
  </>
);

export const ParishesScreen = () => (
  <>
    <Header title="Parishes" />
    <main><p class="card notice">Parishes will appear here as each one confirms its details.</p></main>
  </>
);
