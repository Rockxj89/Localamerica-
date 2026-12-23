-- Dec 22, 2026: the paid places whose own field notes say they're easy to get to go from the red "Rough roads likely"
-- to the green "Easy access" (owner: "if the field notes say easy access then I was wrong and they should not be red").
-- Only the road mark (poi_place_facts.road) changes. No coordinates in here. Undo: the .undo.sql file next to this one.
--
-- Left as they were, because their notes don't quite say it: Bluff #3 ("just off the road"), Scenic View #4 ("full width
-- dirt road"), Scenic View #6 ("easy, fun trail"), Swimming #7 ("easyish access").
update public.poi_place_facts f set road = 'easy', updated_at = now()
from public.poi_locations l
where l.id = f.location_id and lower(l.status) <> 'archived' and lower(l.access) = 'paid' and f.road = 'stock'
  and l.name in (
    'Campsite #1', 'Campsite #3', 'Campsite #4', 'Campsite #5', 'Campsite #6', 'Campsite #7', 'Campsite #8',
    'Campsite #37', 'Campsite #38', 'Campsite #44', 'Campsite #48',
    'Bluff #6', 'Scenic View #2', 'Scenic View #3',
    'Swimming #2', 'Swimming #3', 'Swimming #9', 'Swimming #12', 'Swimming #13');
