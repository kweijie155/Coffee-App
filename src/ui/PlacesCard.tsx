import { useMemo } from 'react';
import { Link } from 'react-router';
import type { Coffee } from '../app/collection';
import { grown, PLACES } from '../app/places';
import { onSight } from './seen';
import { LightFromHome, WorldMap } from './WorldMap';

// At the end of the Beans tab: the world, with the places K had a coffee from. A light
// runs over it from home, and they light up. A tap takes the map along to its own page.
export function PlacesCard({ coffees }: { coffees: Coffee[] }) {
  const { lit } = useMemo(() => grown(coffees), [coffees]);
  if (!lit.size) return null;
  return (
    <section className="places">
      <h2>Where they grew</h2>
      <Link className="world-panel" to="/bags/places" data-card="world" ref={onSight}>
        <WorldMap lit={lit} />
        <LightFromHome />
        <span className="world-sum"><b>{lit.size}</b> of {PLACES.length} origins</span>
      </Link>
    </section>
  );
}
