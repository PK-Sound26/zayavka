/* Сборка файла Word (.docx) для заявки. Библиотека docx подключается снаружи. */
(function (root) {
  'use strict';

  var INTRO = 'Прошу предоставить оборудование для проведения мероприятия. Ответственность за вверенное имущество принимаю на себя.';
  var GREEN_FILL = 'C9E4D5', GREEN_TEXT = '1F6B52', GREY_FILL = 'E6E6E6', LINE = 'BBBBBB';

  function build(docx, d) {
    var Document = docx.Document, Paragraph = docx.Paragraph, TextRun = docx.TextRun, Table = docx.Table,
      TableRow = docx.TableRow, TableCell = docx.TableCell, WidthType = docx.WidthType,
      AlignmentType = docx.AlignmentType, BorderStyle = docx.BorderStyle, ShadingType = docx.ShadingType,
      VerticalAlign = docx.VerticalAlign;

    var FONT = 'Arial';
    var W = 10206; // ширина текста A4 при полях 1,5 см, twips
    var thin = { style: BorderStyle.SINGLE, size: 4, color: LINE };
    var none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
    var allThin = { top: thin, bottom: thin, left: thin, right: thin };
    var allNone = { top: none, bottom: none, left: none, right: none };

    function run(text, o) {
      o = o || {};
      return new TextRun({ text: String(text), font: FONT, size: (o.size || 10) * 2, bold: !!o.bold, color: o.color });
    }
    function para(text, o) {
      o = o || {};
      return new Paragraph({
        alignment: o.align || AlignmentType.LEFT,
        spacing: { before: o.before || 0, after: o.after === undefined ? 0 : o.after },
        children: [run(text, o)]
      });
    }
    function cell(text, width, o) {
      o = o || {};
      return new TableCell({
        width: { size: width, type: WidthType.DXA },
        borders: o.borders || allThin,
        verticalAlign: VerticalAlign.CENTER,
        shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
        margins: { top: 50, bottom: 50, left: 90, right: 90 },
        columnSpan: o.span,
        children: [para(text, { bold: o.bold, align: o.align, size: o.size, color: o.color })]
      });
    }

    var out = [];
    out.push(para('Заявка на оборудование со склада ХПЧ', { size: 14, bold: true, align: AlignmentType.CENTER, after: 120 }));
    out.push(para(INTRO, { size: 10, after: 160 }));

    // поля мероприятия
    var lw = 3000, vw = W - lw;
    function field(label, value) {
      return new TableRow({ cantSplit: true, children: [cell(label, lw, { bold: true }), cell(value || '', vw)] });
    }
    out.push(new Table({
      width: { size: W, type: WidthType.DXA }, columnWidths: [lw, vw],
      rows: [field('Мероприятие, локация:', d.event), field('Место работы:', d.where), field('Ответственный:', d.person),
        field('Дата получения:', d.dateFrom), field('Дата возврата:', d.dateTo)]
    }));
    out.push(para('', { after: 120 }));

    function section(title, rows, markHeader) {
      var cw = [560, 4300, 850, 850, 2446, 1200];
      var res = [];
      res.push(new Table({
        width: { size: W, type: WidthType.DXA }, columnWidths: [W],
        rows: [new TableRow({ cantSplit: true, children: [cell(title, W, { bold: true, fill: GREEN_FILL, color: GREEN_TEXT, size: 11, borders: allNone })] })]
      }));
      var head = ['№', 'Позиция', 'Кол-во', 'Ед.', 'Примечание', markHeader];
      var trs = [new TableRow({
        tableHeader: true, cantSplit: true,
        children: head.map(function (h, i) { return cell(h, cw[i], { bold: true, fill: GREY_FILL, align: AlignmentType.CENTER }); })
      })];
      rows.forEach(function (r, idx) {
        trs.push(new TableRow({
          cantSplit: true,
          children: [
            cell(idx + 1, cw[0], { align: AlignmentType.CENTER }),
            cell(r.name, cw[1]),
            cell(r.qty, cw[2], { align: AlignmentType.CENTER }),
            cell(r.unit, cw[3], { align: AlignmentType.CENTER }),
            cell(r.note || '', cw[4]),
            cell('', cw[5])
          ]
        }));
      });
      res.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, rows: trs }));
      return res;
    }

    out = out.concat(section('СО СКЛАДА', d.warehouse, 'Отметка склада'));
    if (d.channel && d.channel.length) {
      out.push(para('', { after: 120 }));
      out = out.concat(section('С КАНАЛА', d.channel, 'Отметка канала'));
    }
    out.push(para('', { after: 200 }));
    out.push(para('Оборудование получил в исправном состоянии ______________________________', { size: 10, after: 40 }));
    out.push(para('(Фамилия и подпись)', { size: 9, color: '555555' }));

    return new Document({
      creator: 'Заявка на оборудование',
      title: 'Заявка на оборудование',
      styles: { default: { document: { run: { font: FONT, size: 20 } } } },
      sections: [{
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 850, right: 850 } } },
        children: out
      }]
    });
  }

  var api = { build: build, INTRO: INTRO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DocxExport = api;
})(typeof window !== 'undefined' ? window : globalThis);
