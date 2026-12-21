---
'@ggraphic/editor': minor
---

Connectors bound to board elements: the `connector` kind (state key `connectors`) and its tool, with `registerConnectorKind` and `routeConnector` exported from `@ggraphic/editor/board`. The route is derived at every render from the bound elements' boxes, so moving an element writes only that element; a bound end whose element is gone is drawn at its `lastPoint`. A host element kind can declare `dependents`, the instances that cannot outlive removed elements: the editor's delete door removes them in the same history step. `BoardToolContext` gains `elementKind` and `elementBounds`, and the board answers Delete and Backspace through the delete door.
