---
name: autoupgrade-migration-check
description:
   On the autoupgrade module, this skill must be called when a migration requires to be tested against a fresh and an updated store
---

# Update Assistant (autoupgrade) Migration Check

This skill describes the process to follow in order to assess the validity of a pull-request that updates a migration file. Two shops will be launched to compare the database between a fresh installation and an update.

## Requirements

The user input should contain the pull-request on autoupgrade to test, which contains the migration files.

From this pull-request, you should be able to collect:
* The related changes on the PrestaShop repository
* The version of PrestaShop to test the changes on. It can be computed from the files changed.

Confirm all the details with the user before proceeding.

## Procedure

There is a tool to run and compare the database of two shops, which is available there: `https://github.com/PrestaShop/SeamlessUpgradeToolbox/tree/main/autoupgrade-scripts`. Use the environment variable SEAMLESS_UPGRADE_TOOLBOX_PATH to point to the local clone or ask the user to provide it.

* Modify the `.env` file according to the context, especially these keys:
  * `UPGRADE_VERSION`,
  * `UPGRADE_DEVELOPMENT_VERSION` to set it as `true`,
  * `UPGRADE_DEVELOPMENT_BRANCH`,
  * `CREATE_AND_COMPARE_TABLE_DUMP_WITH_FRESH_INSTALL` to set it as `true`,
  * `TABLES_TO_DUMP_AND_COMPARE`.
* Run the script `upgrade.sh` and let it run, it will take a long time. If it fails, let me know as I may have to change a few things in the configuration before trying again.
* Analyse the results by looking at the files in the `dumps/` folder, especially the .patch files.
* List what you checked in the database and the result with 🟢/🟡/🔴.

## What to keep in mind during the diff analysis

* Differences about the collation are not critical and usually happen, as long as utf8mb4 is used.
