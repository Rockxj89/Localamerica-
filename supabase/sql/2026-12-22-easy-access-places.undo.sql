-- Undo: the 19 places back to the red "Rough roads likely", with the "a stock 4WD can make it" line.
update public.poi_place_facts f set road = 'stock', updated_at = now()
from public.poi_locations l
where l.id = f.location_id and lower(l.status) <> 'archived' and lower(l.access) = 'paid' and f.road = 'easy'
  and l.name in (
    'Campsite #1', 'Campsite #3', 'Campsite #4', 'Campsite #5', 'Campsite #6', 'Campsite #7', 'Campsite #8',
    'Campsite #37', 'Campsite #38', 'Campsite #44', 'Campsite #48',
    'Bluff #6', 'Scenic View #2', 'Scenic View #3',
    'Swimming #2', 'Swimming #3', 'Swimming #9', 'Swimming #12', 'Swimming #13');
