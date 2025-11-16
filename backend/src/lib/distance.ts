import { Coordinate } from '../types';

/**
 * Calculate the distance between two coordinates using the Haversine formula
 * @param coord1 First coordinate
 * @param coord2 Second coordinate
 * @returns Distance in kilometers
 */
export function calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = toRadians(coord2.lat - coord1.lat);
  const dLng = toRadians(coord2.lng - coord1.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(coord1.lat)) *
      Math.cos(toRadians(coord2.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return distance;
}

/**
 * Convert degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Find the closest agent to a given coordinate
 * @param coordinate Target coordinate
 * @param agents Array of agents with their coordinates
 * @returns The closest agent or null if no agents provided
 */
export function findClosestAgent<T extends { current_location: Coordinate }>(
  coordinate: Coordinate,
  agents: T[]
): T | null {
  if (agents.length === 0) {
    return null;
  }

  let closestAgent = agents[0];
  let minDistance = calculateDistance(coordinate, agents[0].current_location);

  for (let i = 1; i < agents.length; i++) {
    const distance = calculateDistance(coordinate, agents[i].current_location);
    if (distance < minDistance) {
      minDistance = distance;
      closestAgent = agents[i];
    }
  }

  return closestAgent;
}
