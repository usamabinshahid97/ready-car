import { calculateDistance, findClosestAgent } from '../distance';
import { Coordinate, DeliveryAgent } from '../../types';

describe('Distance Calculation', () => {
  describe('calculateDistance', () => {
    it('should calculate distance between two coordinates', () => {
      const coord1: Coordinate = { lat: 43.6532, lng: -79.3832 };
      const coord2: Coordinate = { lat: 43.6629, lng: -79.3957 };

      const distance = calculateDistance(coord1, coord2);

      // Distance should be approximately 1.5 km
      expect(distance).toBeGreaterThan(1);
      expect(distance).toBeLessThan(2);
    });

    it('should return 0 for same coordinates', () => {
      const coord: Coordinate = { lat: 43.6532, lng: -79.3832 };

      const distance = calculateDistance(coord, coord);

      expect(distance).toBe(0);
    });

    it('should calculate distance for coordinates far apart', () => {
      const toronto: Coordinate = { lat: 43.6532, lng: -79.3832 };
      const newYork: Coordinate = { lat: 40.7128, lng: -74.0060 };

      const distance = calculateDistance(toronto, newYork);

      // Distance should be approximately 550 km
      expect(distance).toBeGreaterThan(500);
      expect(distance).toBeLessThan(600);
    });

    it('should handle negative coordinates', () => {
      const coord1: Coordinate = { lat: -33.8688, lng: 151.2093 }; // Sydney
      const coord2: Coordinate = { lat: -37.8136, lng: 144.9631 }; // Melbourne

      const distance = calculateDistance(coord1, coord2);

      // Distance should be approximately 700 km
      expect(distance).toBeGreaterThan(650);
      expect(distance).toBeLessThan(750);
    });
  });

  describe('findClosestAgent', () => {
    const mockAgents: DeliveryAgent[] = [
      {
        id: 'agent-1',
        name: 'Agent One',
        current_location: { lat: 43.6890, lng: -79.3500 },
        availability_schedule: [{ start: '08:00', end: '16:00' }],
        is_available: true,
      },
      {
        id: 'agent-2',
        name: 'Agent Two',
        current_location: { lat: 43.6420, lng: -79.3720 },
        availability_schedule: [{ start: '09:00', end: '17:00' }],
        is_available: true,
      },
      {
        id: 'agent-3',
        name: 'Agent Three',
        current_location: { lat: 43.6600, lng: -79.3950 },
        availability_schedule: [{ start: '10:00', end: '18:00' }],
        is_available: true,
      },
    ];

    it('should find the closest agent to a coordinate', () => {
      const targetLocation: Coordinate = { lat: 43.6532, lng: -79.3832 };

      const closest = findClosestAgent(targetLocation, mockAgents);

      expect(closest).not.toBeNull();
      expect(closest?.id).toBe('agent-3'); // Agent-3 is closest to 43.6532, -79.3832
    });

    it('should return null for empty agent array', () => {
      const targetLocation: Coordinate = { lat: 43.6532, lng: -79.3832 };

      const closest = findClosestAgent(targetLocation, []);

      expect(closest).toBeNull();
    });

    it('should return the only agent if array has one element', () => {
      const targetLocation: Coordinate = { lat: 43.6532, lng: -79.3832 };
      const singleAgent = [mockAgents[0]];

      const closest = findClosestAgent(targetLocation, singleAgent);

      expect(closest).not.toBeNull();
      expect(closest?.id).toBe('agent-1');
    });

    it('should handle identical locations', () => {
      const targetLocation: Coordinate = { lat: 43.6890, lng: -79.3500 };

      const closest = findClosestAgent(targetLocation, mockAgents);

      expect(closest).not.toBeNull();
      expect(closest?.id).toBe('agent-1'); // Exact match
    });
  });
});
