import { Icon } from '../app/landing/Icon';
import styles from './rooms.module.css';

export function RoomsOverview({ hotelOpen, onToggleHotel, capacity, occupied, available, percent }: {
  hotelOpen: boolean;
  onToggleHotel: () => void;
  capacity: number;
  occupied: number;
  available: number;
  percent: number;
}) {
  const metrics = [
    { label: 'Total rooms', value: capacity },
    { label: 'Occupied', value: occupied },
    { label: 'Available', value: available },
    { label: 'Occupancy', value: `${percent}%` },
  ];

  return <section className={styles.overview} aria-labelledby="rooms-heading">
    <header className={styles.overviewHeader}>
      <h1 id="rooms-heading">Rooms</h1>
      <p>Manage room availability, guest stays and housekeeping.</p>
      <button type="button" className={styles.openHotel} aria-expanded={hotelOpen}
        aria-controls={hotelOpen ? 'rooms-hotel-view' : undefined} onClick={onToggleHotel}>
        <Icon name="layers" />{hotelOpen ? 'Hide hotel view' : 'Open hotel view'}
      </button>
    </header>
    <dl className={styles.metrics} aria-label="Room occupancy">
      {metrics.map(({ label, value }) => <div key={label}>
        <dt>{label}</dt><dd>{value}
          {label === 'Occupancy' && <meter min={0} max={100} value={percent} aria-label="Occupancy percentage" />}
        </dd>
      </div>)}
    </dl>
  </section>;
}
