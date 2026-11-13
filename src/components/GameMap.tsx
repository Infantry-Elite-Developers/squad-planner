import { MapContainer, ImageOverlay } from 'react-leaflet';
import { CRS } from 'leaflet';
import { mapBounds } from '../map/coords';

type Props = { image_url: string; width: number; height: number };

export default function GameMap({ image_url, width, height }: Props) {
    return (
        <MapContainer
            crs={CRS.Simple}
            bounds={mapBounds(width, height)}
            maxBounds= {mapBounds(width, height)}
            maxBoundsViscosity={0.8}
            minZoom={-4}
            maxZoom={2}
            zoomSnap={0.25}
            zoomDelta={0.5}
            attributionControl= {false}
            style={{ height: '100%', width: '100%' }}
        >
            <ImageOverlay url={image_url} bounds={mapBounds(width, height)} />
        </MapContainer>
    );
}
