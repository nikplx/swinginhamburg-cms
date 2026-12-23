import * as migration_20260322_135644 from './20260322_135644';
import * as migration_20260325_100404 from './20260325_100404';
import * as migration_20260325_160803 from './20260325_160803';
import * as migration_20260405_150616 from './20260405_150616';
import * as migration_20260414_202159 from './20260414_202159';
import * as migration_20260522_133218 from './20260522_133218';
import * as migration_20260525_125629 from './20260525_125629';
import * as migration_20260606_175302 from './20260606_175302';
import * as migration_20260612_220819 from './20260612_220819';
import * as migration_20261121_182247_new_events_model from './20261121_182247_new_events_model';
import * as migration_20261222_211653_event_description_plain_text from './20261222_211653_event_description_plain_text';
import * as migration_20261222_212815_organization_description_plain_text from './20261222_212815_organization_description_plain_text';
import * as migration_20261223_110254_event_type_metadata from './20261223_110254_event_type_metadata';
import * as migration_20261223_110603_drop_event_level from './20261223_110603_drop_event_level';
import * as migration_20261223_111348_music_style_default from './20261223_111348_music_style_default';
import * as migration_20261223_130106_event_category from './20261223_130106_event_category';
import * as migration_20261223_130108_drop_event_festival from './20261223_130108_drop_event_festival';
import * as migration_20261223_140000_revoke_non_admin_api_keys from './20261223_140000_revoke_non_admin_api_keys';

export const migrations = [
  {
    up: migration_20260322_135644.up,
    down: migration_20260322_135644.down,
    name: '20260322_135644',
  },
  {
    up: migration_20260325_100404.up,
    down: migration_20260325_100404.down,
    name: '20260325_100404',
  },
  {
    up: migration_20260325_160803.up,
    down: migration_20260325_160803.down,
    name: '20260325_160803',
  },
  {
    up: migration_20260405_150616.up,
    down: migration_20260405_150616.down,
    name: '20260405_150616',
  },
  {
    up: migration_20260414_202159.up,
    down: migration_20260414_202159.down,
    name: '20260414_202159',
  },
  {
    up: migration_20260522_133218.up,
    down: migration_20260522_133218.down,
    name: '20260522_133218',
  },
  {
    up: migration_20260525_125629.up,
    down: migration_20260525_125629.down,
    name: '20260525_125629',
  },
  {
    up: migration_20260606_175302.up,
    down: migration_20260606_175302.down,
    name: '20260606_175302',
  },
  {
    up: migration_20260612_220819.up,
    down: migration_20260612_220819.down,
    name: '20260612_220819',
  },
  {
    up: migration_20261121_182247_new_events_model.up,
    down: migration_20261121_182247_new_events_model.down,
    name: '20261121_182247_new_events_model',
  },
  {
    up: migration_20261222_211653_event_description_plain_text.up,
    down: migration_20261222_211653_event_description_plain_text.down,
    name: '20261222_211653_event_description_plain_text',
  },
  {
    up: migration_20261222_212815_organization_description_plain_text.up,
    down: migration_20261222_212815_organization_description_plain_text.down,
    name: '20261222_212815_organization_description_plain_text',
  },
  {
    up: migration_20261223_110254_event_type_metadata.up,
    down: migration_20261223_110254_event_type_metadata.down,
    name: '20261223_110254_event_type_metadata',
  },
  {
    up: migration_20261223_110603_drop_event_level.up,
    down: migration_20261223_110603_drop_event_level.down,
    name: '20261223_110603_drop_event_level',
  },
  {
    up: migration_20261223_111348_music_style_default.up,
    down: migration_20261223_111348_music_style_default.down,
    name: '20261223_111348_music_style_default',
  },
  {
    up: migration_20261223_130106_event_category.up,
    down: migration_20261223_130106_event_category.down,
    name: '20261223_130106_event_category',
  },
  {
    up: migration_20261223_130108_drop_event_festival.up,
    down: migration_20261223_130108_drop_event_festival.down,
    name: '20261223_130108_drop_event_festival',
  },
  {
    up: migration_20261223_140000_revoke_non_admin_api_keys.up,
    down: migration_20261223_140000_revoke_non_admin_api_keys.down,
    name: '20261223_140000_revoke_non_admin_api_keys'
  },
];
