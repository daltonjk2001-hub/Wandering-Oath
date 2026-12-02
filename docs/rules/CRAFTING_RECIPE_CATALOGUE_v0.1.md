# Crafting Recipe Catalogue v0.1

These are the first bounded recipes implemented by Stage 31. Material names are typed campaign stock, not a universal trade standard. A character must know the recipe, meet its Skill rank, have the listed stock, tools and workspace, and record a project before work begins.

## Starter recipes

### Field Tool Kit
- Class: Simple; 1 Work Point; target 1 success per four-hour Work Session.
- Skill: Crafting; minimum Rank 0; Attribute: Intellect or Might.
- Workspace: Field; specialized tool requirement: none.
- Materials: 1 Common wood.
- Output: Field Tool Kit; category Tool; Bulk 1; tool kind field-kit.
- Quality options: Durable, Lightweight, Reliable, Precise (choose at most one).
- Function: satisfies field-repair tool requirement; no generic roll bonus.

### Field Repair — Damaged Gear
- Class: Simple; 1 Work Point; target 1.
- Skill: Crafting; minimum Rank 0; Attribute: Intellect or Might.
- Workspace: Field; required tool kind: field-kit.
- Materials: 1 Common repair-stock.
- Target: one carried damaged weapon, armor item, tool or gear item.
- Result: target condition becomes intact on completion.
- Quality options: Durable or Reliable (at most one).

### Camp Tool — Pegs and Wedges
- Class: Simple; 1 Work Point; target 1.
- Skill: Crafting; minimum Rank 0; Attribute: Intellect or Might.
- Workspace: Field; no specialized tools.
- Materials: 1 Common wood.
- Output: Camp Peg and Wedge Bundle; category Gear; Bulk 1.
- Quality options: Durable, Lightweight, Efficient (at most one).

## Workshop recipes

### Basic Workshop Weapon
- Class: Standard; 2 Work Points; target 2.
- Skill: Crafting; minimum Rank 1; Attribute: Might or Intellect.
- Workspace: Workshop; tool kind: smithing-kit.
- Materials: 1 Common metal and 1 Common wood.
- Output: Crafted One-Handed Weapon; category Weapon; Bulk 1.
- Quality options: Durable, Lightweight, Reliable (at most one).

### Fitted Leather Armor
- Class: Complex; 4 Work Points; target 3.
- Skill: Crafting; minimum Rank 2; Attribute: Intellect or Might.
- Workspace: Workshop; tool kind: leatherworker-kit.
- Materials: 2 Fine leather and 1 Common thread.
- Output: Fitted Leather Armor; category Armor; Bulk 2.
- Quality options: Durable, Lightweight, Concealable (at most one).

### Workshop Repair — Broken Equipment
- Class: Complex; 4 Work Points; target 3.
- Skill: Crafting; minimum Rank 2; Attribute: Intellect or Might.
- Workspace: Workshop; tool kind: repair-kit.
- Materials: 2 Common repair-stock and 1 Common metal.
- Target: one carried broken weapon, armor item, tool or gear item.
- Result: target condition becomes intact on completion.
- Quality options: Durable, Reliable or Precise (at most one).

## Specialist recipe

### Masterwork Precision Instrument
- Class: Masterwork; 6 Work Points; target 4.
- Skill: Crafting; minimum Rank 4; Attribute: Intellect.
- Workspace: Specialist; tool kind: precision-kit.
- Materials: 2 Fine metal and 1 Rare crystal.
- Output: Masterwork Precision Instrument; category Tool; Bulk 1; tool kind precision.
- Quality options: Durable, Lightweight, Reliable, Precise or Efficient (choose up to two).

No Legendary recipe is part of this catalogue. Legendary work requires its own campaign-authored blueprint, unique materials, risks, tools, setting-level access and an explicit mechanical limit.

## Additional research and construction recipes

### Field Shelter Frame
- Class: Complex; 4 Work Points; target 3.
- Skill: Crafting; minimum Rank 2; Attribute: Might or Intellect.
- Workspace: Field; tool kind: carpenter-kit.
- Materials: 3 Common wood and 2 Common rope.
- Output: Field Shelter Frame; category Gear; Bulk 4; tags construction, shelter and portable-structure.
- Quality options: Durable, Lightweight, Reliable or Efficient (choose at most one).

### Research Dossier
- Class: Complex; 4 Work Points; target 3.
- Skill: Investigation; minimum Rank 2; Attribute: Intellect.
- Workspace: Workshop; tool kind: archive-kit.
- Materials: 2 Common paper and 1 Fine ink.
- Output: A persistent Research Dossier record in the campaign research archive; it is not a magical item and grants no automatic discovery or skill bonus.
- Quality options: Precise or Reliable (choose at most one).
- Risk: A weak source or flawed inference can leave a false conclusion in the record.
