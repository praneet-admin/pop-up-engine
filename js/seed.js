/*
 * Demo data. Every business, person and place here is fictional.
 * Money is in minor units (e.g. 1800 = 18.00 in the app's currency).
 *
 * The set is chosen so the engine shows a range of outcomes:
 *   Kettle & Crumb × Hearth Street Bakery  -> workable (the café + baker case)
 *   Saltmarsh Loft × Stillwater Breathwork -> workable
 *   Ferris Hall × Pressed Leaf Letterpress -> near miss (too far to travel)
 *   Kettle & Crumb × Quiz Collective       -> near miss (room too small)
 *   Kettle & Crumb × Pip & Pan Cookery     -> near miss (no kitchen)
 *   most other pairs                       -> not workable (days/times/facilities)
 */
(function (root) {
  'use strict';

  var T = '2026-01-01T09:00:00.000Z';

  function opportunities() {
    return [
      {
        id: 'seed-venue-kettle', kind: 'venue',
        businessName: 'Kettle & Crumb Café',
        offerTitle: 'Back room with long tables, quiet weekday afternoons',
        description: 'Seats 24 at four long tables. Counter service stays open, so guests can buy drinks.',
        district: 'old-market', locationNote: 'Corner of Wool Lane',
        days: ['tue', 'wed'], start: '14:00', end: '17:30',
        capacity: 24, facilities: ['seating', 'power', 'sink', 'step-free'],
        hourlyRate: 1800, flatFee: 1500,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-venue-loft', kind: 'venue',
        businessName: 'Saltmarsh Yoga Loft',
        offerTitle: 'Sprung-floor studio between morning classes',
        description: 'Mats and blocks provided. No food or drink beyond water.',
        district: 'harbourside', locationNote: 'Above the chandlery, Quay Street',
        days: ['mon', 'thu'], start: '09:30', end: '12:30',
        capacity: 14, facilities: ['open-floor', 'power', 'step-free', 'storage'],
        hourlyRate: 2200, flatFee: 0,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-venue-ferris', kind: 'venue',
        businessName: 'Ferris Hall Community Room',
        offerTitle: 'Large hall with kitchen, free Saturday mornings',
        description: 'Run by a volunteer committee. Chairs and trestle tables for 60.',
        district: 'northgate', locationNote: 'Behind Northgate library',
        days: ['sat'], start: '09:00', end: '13:00',
        capacity: 60, facilities: ['seating', 'power', 'sink', 'kitchen', 'screen', 'step-free'],
        hourlyRate: 3000, flatFee: 2500,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-act-hearth', kind: 'activity',
        businessName: 'Hearth Street Bakery',
        offerTitle: 'Sourdough shaping workshop',
        description: 'Guests shape and score a loaf to bake at home. Dough is proved at the bakery beforehand.',
        district: 'canal-quarter', locationNote: '',
        days: ['tue', 'thu'], start: '13:00', end: '18:00',
        sessionMin: 120, setupMin: 30, packdownMin: 20,
        minGroup: 6, maxGroup: 16, needs: ['seating', 'power', 'sink'],
        maxTravelKm: 5, hostFee: 6000, materialsPerPerson: 450, ticketPrice: 3200,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-act-stillwater', kind: 'activity',
        businessName: 'Stillwater Breathwork',
        offerTitle: 'Morning breath and stretch session',
        description: 'Gentle, beginner-friendly. Instructor brings a speaker.',
        district: 'harbourside', locationNote: '',
        days: ['mon', 'thu'], start: '09:00', end: '11:30',
        sessionMin: 60, setupMin: 10, packdownMin: 10,
        minGroup: 4, maxGroup: 12, needs: ['open-floor'],
        maxTravelKm: 2, hostFee: 3000, materialsPerPerson: 0, ticketPrice: 1500,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-act-pressed', kind: 'activity',
        businessName: 'Pressed Leaf Letterpress',
        offerTitle: 'Print-your-own greeting cards',
        description: 'Two tabletop presses. Each guest leaves with six cards and envelopes.',
        district: 'elm-park', locationNote: '',
        days: ['sat'], start: '10:00', end: '14:00',
        sessionMin: 150, setupMin: 20, packdownMin: 10,
        minGroup: 8, maxGroup: 12, needs: ['seating', 'power'],
        maxTravelKm: 3, hostFee: 4500, materialsPerPerson: 600, ticketPrice: 2800,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-act-quiz', kind: 'activity',
        businessName: 'Larkfield Quiz Collective',
        offerTitle: 'Teatime general-knowledge quiz',
        description: 'Teams of four, six rounds, small prizes.',
        district: 'millbrook', locationNote: '',
        days: ['tue', 'wed'], start: '15:00', end: '20:00',
        sessionMin: 120, setupMin: 15, packdownMin: 15,
        minGroup: 30, maxGroup: 48, needs: ['seating', 'power'],
        maxTravelKm: 4, hostFee: 2500, materialsPerPerson: 100, ticketPrice: 500,
        createdAt: T, updatedAt: T
      },
      {
        id: 'seed-act-pippan', kind: 'activity',
        businessName: 'Pip & Pan Cookery',
        offerTitle: 'After-school pizza making for kids',
        description: 'Ages 7–11. Each child tops and bakes a small pizza.',
        district: 'old-market', locationNote: '',
        days: ['wed', 'fri'], start: '14:00', end: '17:00',
        sessionMin: 90, setupMin: 20, packdownMin: 20,
        minGroup: 6, maxGroup: 10, needs: ['seating', 'sink', 'kitchen'],
        maxTravelKm: 3, hostFee: 3500, materialsPerPerson: 350, ticketPrice: 1800,
        createdAt: T, updatedAt: T
      }
    ];
  }

  function proposals() {
    return [
      {
        id: 'seed-prop-1',
        venueId: 'seed-venue-kettle', activityId: 'seed-act-hearth',
        title: 'Sourdough Tuesdays at Kettle & Crumb',
        day: 'tue', start: '14:30',
        attendees: 12, ticketPrice: 3200, venueSharePct: 30,
        status: 'reviewing',
        notes: 'Café sells a drink with each ticket. Try a single pilot session first.',
        snapshot: {
          venueName: 'Kettle & Crumb Café', venueOffer: 'Back room with long tables, quiet weekday afternoons',
          activityName: 'Hearth Street Bakery', activityOffer: 'Sourdough shaping workshop'
        },
        createdAt: T, updatedAt: T
      }
    ];
  }

  var api = { opportunities: opportunities, proposals: proposals };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.PopUp = root.PopUp || {}; root.PopUp.seed = api; }
})(typeof window !== 'undefined' ? window : this);
