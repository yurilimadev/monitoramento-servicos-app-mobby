const PROP_SPREADSHEET_ID = 'SPREADSHEET_ID';
const SPREADSHEET_ID_PADRAO = '18zcBi2PG2-8R8F6fOLHbXnAJGQwLgJC181_md4nOPjo';
const ABA_TRANSACOES = 'transacoes';
const HEADERS_PADRAO = [
  'codigo_unico',
  'dia_da_atualizacao',
  'secretaria',
  'nome_agrupamento',
  'serviço',
  'aberto',
  'em andamento',
  'encerrado',
  'responsavel',
  'observacao',
];

function doPost(e) {
  try {
    const params = JSON.parse(e.postData.contents);
    const aba = params.target || ABA_TRANSACOES;
    const sheet = garantirAba(aba);
    const resultado = upsertLinhas(sheet, params.data || []);

    return json({ success: true, ...resultado });
  } catch (err) {
    return json({ success: false, error: err.toString() });
  }
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.openById(obterSpreadsheetId());
    return json({
      ok: true,
      spreadsheetId: obterSpreadsheetId(),
      abas: ss.getSheets().map(s => {
        const colunas = s.getLastColumn();
        const cabecalhos = colunas > 0
          ? s.getRange(1, 1, 1, colunas).getValues()[0]
          : [];
        return {
          nome: s.getName(),
          linhas: Math.max(0, s.getLastRow() - 1),
          colunas,
          cabecalhos,
        };
      }),
    });
  } catch (err) {
    return json({ ok: false, error: err.toString() });
  }
}

function doOptions(e) {
  return ContentService
    .createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function obterSpreadsheetId() {
  return PropertiesService.getScriptProperties().getProperty(PROP_SPREADSHEET_ID) || SPREADSHEET_ID_PADRAO;
}

function garantirAba(nome) {
  const ss = SpreadsheetApp.openById(obterSpreadsheetId());
  let sheet = ss.getSheetByName(nome);
  if (!sheet) {
    sheet = ss.insertSheet(nome);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS_PADRAO);
  }
  return sheet;
}

function mapearParaHeaders(headers, row) {
  return headers.map(h => {
    const chave = removerAcentos(h);
    return row[chave] ?? row[chave.replace(/\s+/g, '_')] ?? row[h] ?? '';
  });
}

function upsertLinhas(sheet, body) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idxCodigo = headers.indexOf('codigo_unico');

  const results = body.map(row => {
    const codigo = row.codigo_unico;
    const existingRowIndex = data.findIndex((r, i) => i > 0 && r[idxCodigo] === codigo);
    const newRow = mapearParaHeaders(headers, row);

    if (existingRowIndex > 0) {
      sheet.getRange(existingRowIndex + 1, 1, 1, headers.length).setValues([newRow]);
      return { codigo_unico: codigo, status: 'updated' };
    }
    sheet.appendRow(newRow);
    return { codigo_unico: codigo, status: 'created' };
  });

  return { results };
}

function removerAcentos(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
