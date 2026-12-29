import { useMemo } from 'react';
import { Link } from 'react-router';
import type { Coffee } from '../app/collection';
import { grown, PLACES } from '../app/places';
import { WorldMap } from './WorldMap';

// At the end of the Beans tab: the world, with the places K had a coffee from.
export function PlacesCard({ coffees }: { coffees: Coffee[] }) {
  const { lit } = useMemo(() => grown(coffees), [coffees]);
  if (!lit.size) return null;
  return (
    <section className="places">
      <h2>Where they grew</h2>
      <Link className="world-panel" to="/bags/places">
        <WorldMap lit={lit} />
        <span className="world-sum"><b>{lit.size}</b> of {PLACES.length} origins</span>
      </Link>
    </section>
  );
}
