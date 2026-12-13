import GroundFloorPreview from '../ROS2 Simulation/phase3/GroundFloorPreview';
import styles from './reception.module.css';

export function FleetHeading({ worker = false }: { worker?: boolean }) {
  return <header className={`ops-section-head ${styles.fleetHeading}${worker ? ' ' + styles.workerFleetHeading : ''}`}>
    <h1>{worker ? 'Fleet & Deliveries' : 'Fleet'}</h1>
    <p>{worker ? 'Monitor robot deliveries, track service progress and manage delivery exceptions.' :
      'Monitor robot deliveries and explore your hotel environment.'}</p>
  </header>;
}

export function FleetFrame({ protectedViewer = false, guest = false }: { protectedViewer?: boolean; guest?: boolean }) {
  return <div className={protectedViewer
    ? `${styles.fleetFrame} ${styles.protectedFleetFrame}${guest ? '' : ' ops-delivery-sections'}` : styles.fleetFrame}>
    <GroundFloorPreview />
  </div>;
}
