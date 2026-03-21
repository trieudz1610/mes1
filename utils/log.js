const chalk = require('chalk');
const gradient = require('gradient-string');
const runtimeLogger = require('./runtimeLogger');

module.exports = (data, option) => {
  let coloredData = '';
  const scope = String(option || 'LOG');

  switch (option) {
    case 'warn':
      coloredData = gradient('#3aed34', '#c2ed34').multiline('[ WARN ] -> ' + data);
      console.log(chalk.bold(coloredData));
      break;
    case 'error':
      coloredData = chalk.bold.hex('#FF0000')('[ WARN ] -> ') + chalk.bold.red(data);
      console.log(coloredData);
      break;
    default:
      coloredData = gradient('#ed3491', '#cb34ed', '#347bed', '#deed34').multiline(`${option} : ` + data);
      console.log(chalk.bold(coloredData));
      break;
  }

  runtimeLogger.appendLog('console', String(data), {
    level: option === 'error' ? 'error' : option === 'warn' ? 'warn' : 'info',
    scope
  });
};

module.exports.loader = (data, option) => {
  let coloredData = '';
  const scope = '[ vtr remake ]';

  switch (option) {
    case 'warn':
      coloredData = gradient('#00FFFF', '#00FF33', '#FFCCFF', '#ed3491', '#0000FF', '#cb34ed', '#00FF00', '#347bed', '#00EE00').multiline('[ vtr remake ] -> ' + data);
      console.log(chalk.bold(coloredData));
      break;
    case 'error':
      coloredData = chalk.bold.hex('#FF0000')('[ vtr remake ] -> ') + chalk.bold.red(data);
      console.log(coloredData);
      break;
    default:
      coloredData = gradient('#ed3491', '#cb34ed', '#347bed', '#3366FF', '#FF3366', '#0000FF', '#00DD00').multiline('[ vtr remake ] -> ' + data);
      console.log(chalk.bold(coloredData));
      break;
  }

  runtimeLogger.appendLog('console', String(data), {
    level: option === 'error' ? 'error' : option === 'warn' ? 'warn' : 'info',
    scope
  });
};

module.exports.appendLog = runtimeLogger.appendLog;
module.exports.getLogRoot = runtimeLogger.getLogRoot;
module.exports.serializeError = runtimeLogger.serializeError;
module.exports.writeCommandError = runtimeLogger.writeCommandError;
module.exports.writeCrashReport = runtimeLogger.writeCrashReport;
module.exports.writeRequestError = runtimeLogger.writeRequestError;
module.exports.writeRestartEvent = runtimeLogger.writeRestartEvent;
