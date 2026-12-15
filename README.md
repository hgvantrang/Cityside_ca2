# Cityside — Dublin Retail Intelligence

A decision-support prototype for exploring pedestrian activity, urban context, weather and retail activation resource allocation in Dublin.

## Deployment

This repository is configured for a static GitHub Pages deployment. The production application should be published as `index.html` in the repository root.

## Data integrity

- Footfall data must be sourced from validated Dublin City Council releases.
- Counter coordinates must be joined using verified counter identifiers.
- Open-Meteo forecast/model data must be distinguished from official station observations.
- Secrets and private credentials must never be committed to this repository.
- Sample values must remain visibly labelled and must not drive real deployment decisions.

## Current status

Deployment scaffold only. Replace the temporary `index.html` with the reviewed application before enabling public access.
