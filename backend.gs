function doGet(e) {
  var action = e.parameter.action;
  
  if (action === 'getTabs') {
    return handleGetTabs();
  } else if (action === 'getColumns') {
    return handleGetColumns(e.parameter.tabName);
  }
  
  return ContentService.createTextOutput(JSON.stringify({error: "Invalid Action"}))
    .setMimeType(ContentService.MimeType.JSON);
}

function handleGetTabs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  var tabNames = sheets.map(function(sheet) { return sheet.getName(); });
  
  return ContentService.createTextOutput(JSON.stringify({tabs: tabNames}))
    .setMimeType(ContentService.MimeType.JSON);
}

function handleGetColumns(tabName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({error: "Tab not found"}))
      .setMimeType(ContentService.MimeType.JSON);
  }
  
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    return ContentService.createTextOutput(JSON.stringify({columns: []}))
      .setMimeType(ContentService.MimeType.JSON);
  }
  
  var lastRow = sheet.getLastRow();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var uniqueValues = {};
  
  for (var i = 0; i < headers.length; i++) {
    uniqueValues[headers[i]] = [];
  }
  
  if (lastRow > 1) {
    var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    var colSets = {};
    for (var i = 0; i < headers.length; i++) {
      colSets[headers[i]] = {};
    }
    
    for (var r = 0; r < data.length; r++) {
      for (var c = 0; c < headers.length; c++) {
        var val = String(data[r][c]).trim();
        if (val !== "") {
          colSets[headers[c]][val] = true;
        }
      }
    }
    
    for (var i = 0; i < headers.length; i++) {
      var keys = Object.keys(colSets[headers[i]]);
      // Sort alphabetically for better UX
      keys.sort(function(a, b) { return a.localeCompare(b); });
      uniqueValues[headers[i]] = keys.slice(0, 150); // Limit to 150 unique options to prevent huge payloads
    }
  }

  return ContentService.createTextOutput(JSON.stringify({
    columns: headers,
    uniqueValues: uniqueValues
  }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var tabName = data.tabName;
    var rowData = data.rowData;
    
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(tabName);
    
    if (!sheet) {
      return ContentService.createTextOutput(JSON.stringify({error: "Tab not found"}))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    sheet.appendRow(rowData);
    
    return ContentService.createTextOutput(JSON.stringify({success: true}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({error: error.message}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
