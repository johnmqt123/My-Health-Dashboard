# John's Assistant

*A personal assistant application that began as a health dashboard and is evolving into a comprehensive daily life management system.*

---

## Overview

John's Assistant is a personal project designed to simplify everyday life by bringing health tracking, reminders, organization, and personal productivity together in a single application.

The project began as **My Health Dashboard**, focused primarily on medication tracking and health management. As development progressed, the vision expanded into a full-featured personal assistant that helps manage many aspects of daily life while keeping health at its core.

The application is being designed with an emphasis on simplicity, reliability, ease of use, and long-term maintainability.

---

## Project Vision

The goal is to create an application that becomes the primary starting point for each day by combining:

* Personal health management
* Daily organization
* Reminders
* Quick access to frequently used apps
* Personal information management
* Intelligent assistance through AI

Rather than replacing existing applications, John's Assistant is intended to work alongside them, providing one central dashboard for daily activities.

---

## Current Features

Current development includes:

* Medication Center
* Blood Pressure Center
* Weight Center
* Exercise Center

These features form the foundation of the application.

---

## Planned Features

Future development includes:

* CPAP Center
* Nutrition and Diet Tracking
* Grocery List
* Calendar Integration
* Quick Access Dashboard
* Daily Startup Routine
* Weather Integration
* AI-powered Personal Assistant
* Reports and Trends
* Contacts
* Notes
* Emergency Information
* Recovery Instructions
* Additional health and productivity tools

Development priorities are documented in the project roadmap.

---

## Design Principles

This project follows several guiding principles:

* Keep the interface simple and uncluttered.
* Make frequently used actions easy to access.
* Build features incrementally.
* Favor reliability over unnecessary complexity.
* Design for both desktop and iPhone use.
* Allow future expansion without major redesign.

---

## Technology Stack

Current technologies include:

* HTML5
* CSS3
* JavaScript
* Local Storage

Future versions may incorporate additional technologies as the project grows.

---

## Backup and Restore

Backups are JSON files containing the 32 supported local storage keys. Version 2
preserves whether each key was absent as well as its exact stored value.
Backup and restore activity timestamps remain local and are not included.

Restore validates the file before changing storage. Restoring version 2 replaces
the supported keys, including removing keys that were absent in the backup.
Version 1 backups remain supported; they restore their original 22 keys and leave
the five compatibility profile keys unchanged. The five other keys are reset to
their application defaults: unrecorded CPAP supplies, built-in exercise types,
empty food references and hidden-medication list, and no diary draft. Existing
values for these five keys are removed, including any unfinished draft.

If a storage write fails, restore attempts to roll back the changes and reports
if recovery is incomplete. After restore, the application reloads and may
initialize or normalize values as it normally does; for example, it recreates
default exercise types if that key is absent.

Validation checks the backup structure, stored data types, and critical record
shapes and dates used during startup. It does not validate every field or clinical
value. A backup cannot be created or restored if stored data fails these checks.
The five read-only compatibility keys accept any valid JSON value.

Flat and grouped nutrition history is left unchanged during initialization.
Grouped records retain parent metadata and totals, but calculations use child
entries only because the parent totals' relationship to them is unknown. Dates
are validated per entry, including child dates and parent-date fallback.
Nutrition values must be finite non-negative numbers or decimal numeric strings;
invalid or conflicting aliases, ambiguous groups, and numbers that cannot be
safely round-tripped or summed are rejected before restore changes storage, as
are backups with duplicate JSON fields. If stored nutrition history already
contains an invalid entry, the Nutrition card enters read-only mode: the stored
data is never changed, invalid entries are excluded from totals, a notice is
shown, and logging, editing, and deleting nutrition entries is turned off while
the rest of the card stays usable. Restore a valid backup or correct the data
to leave read-only mode. History and daily totals are rounded to one decimal
for display only; stored values keep full precision and calculations use
JavaScript numbers. Some older backups may require correction before they can
be restored.

Food Reference displays use a validated view while retaining the original saved
fields, including additional metadata. If saved references contain invalid or
unsafe data, Food Reference changes are blocked and the original data is left
untouched. Restore a valid backup or correct the data, then reload. This protection
is independent of Nutrition history read-only mode.

Backups can contain sensitive personal information. Store them securely.

---

## Project Documentation

Project documentation is maintained separately to keep the codebase organized.

Documentation includes:

* README
* Vision
* Project Roadmap
* Architecture
* Ideas Backlog
* Feature Design Specifications

Each feature is documented before implementation whenever practical.

---

## Current Development Status

**Status:** Active Development

The project is currently focused on building a solid architectural foundation before expanding functionality.

Features are being designed, documented, implemented, and tested incrementally.

---

## Development Philosophy

John's Assistant is intended to be a long-term personal project.

Rather than rushing to add features, the focus is on thoughtful design, clean organization, and steady improvement over time.

Each enhancement should make the application more useful while preserving a clean and intuitive user experience.

---

## Acknowledgments

Development is assisted by:

* ChatGPT
* GitHub Copilot

These tools are used to support planning, documentation, software design, debugging, and implementation throughout the project.
