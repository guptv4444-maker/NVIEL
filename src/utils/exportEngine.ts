import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { AdminAuthProfile } from '../types';
import { appToast } from './appDialogs';

export interface ExportDataOptions {
  datasetType: 'users' | 'requests' | 'orders' | 'creators' | 'businesses' | 'financials' | 'employees' | 'audit_logs';
  authProfile: AdminAuthProfile;
  data: any[];
  title?: string;
  subtitle?: string;
}

/**
 * Format timestamp into standard readable format
 */
function formatTimestamp(isoString?: string): string {
  if (!isoString) return 'N/A';
  try {
    const d = new Date(isoString);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return isoString;
  }
}

/**
 * Professional Real Excel (.xlsx) Generator using SheetJS
 */
export function exportToExcel(options: ExportDataOptions): void {
  const { datasetType, authProfile, data, title } = options;
  const isFounder = authProfile.role === 'FOUNDER';

  if (datasetType === 'financials' && !isFounder) {
    appToast.error('Security Alert: Financial export is restricted to the Founder account.');
    return;
  }

  // 1. Sanitize & format rows based on RBAC clearance
  const formattedRows = data.map((item, index) => {
    const row: Record<string, any> = { 'S.No': index + 1 };

    switch (datasetType) {
      case 'orders':
        row['Order ID'] = item.orderId || item.id;
        row['Transaction ID'] = item.transactionId || 'TXN-' + item.id;
        row['Title'] = item.orderTitle || item.title || 'Custom Order';
        row['Category'] = item.category || 'General';
        row['Customer Name'] = item.customerName || 'Customer';
        row['Customer City'] = item.customerCity || 'N/A';
        row['Creator / Studio'] = item.creatorName || 'Artisan';
        row['Creator Type'] = item.creatorType === 'small_business' ? 'Small Business Workshop' : 'Individual Artist';
        row['Status'] = (item.orderStatus || item.status || 'IN_PRODUCTION').replace(/_/g, ' ');
        row['Delivery Status'] = item.deliveryStatus || 'Pending';
        if (isFounder) {
          row['Gross Value (INR)'] = item.grossAmountRupees || item.suggestedBudgetRupees || 0;
          row['Platform Fee 5% (INR)'] = item.platformFeeRupees || Math.round((item.grossAmountRupees || 0) * 0.05);
          row['Creator Payout (INR)'] = item.creatorPayoutRupees || Math.round((item.grossAmountRupees || 0) * 0.95);
          row['Settlement Status'] = item.settlementStatus || 'Escrow Secured';
        }
        row['Created Date'] = formatTimestamp(item.createdAt);
        break;

      case 'requests':
        row['Request ID'] = item.id;
        row['Requirement Title'] = item.title;
        row['Category'] = item.category;
        row['Sub-Category'] = item.subCategory || 'N/A';
        row['Customer'] = item.customerName;
        row['City'] = item.customerCity;
        row['Status'] = (item.status || 'new').toUpperCase();
        row['Bids Received'] = item.bidsCount || 0;
        row['Estimated Budget (INR)'] = item.suggestedBudgetRupees || 0;
        row['Assigned Creator'] = item.assignedCreatorName || 'Unassigned (Bidding Open)';
        row['First Response (Mins)'] = item.timeToFirstResponseMinutes || 'Pending';
        row['Created At'] = formatTimestamp(item.createdAt);
        break;

      case 'creators':
      case 'businesses':
        row['ID'] = item.id;
        row['Name'] = item.name;
        row['Studio / Business Name'] = item.businessName || item.name;
        row['Type'] = item.creatorType === 'small_business' ? 'Small Business MSME' : 'Individual Creator';
        row['City'] = item.city;
        row['Rating'] = item.rating ? `${item.rating} / 5.0` : 'New';
        row['Reviews'] = item.reviewsCount || 0;
        row['Completed Orders'] = item.ordersCompleted || 0;
        row['Response Rate'] = `${item.responseRatePercent || 95}%`;
        row['KYC Verified'] = item.isVerified ? 'YES' : 'PENDING';
        if (isFounder) {
          row['Gross Earnings (INR)'] = item.totalGrossEarningsRupees || 0;
          row['Pending Payout (INR)'] = item.payoutPendingRupees || 0;
          row['Bank UPI'] = item.upiId || 'Encrypted';
        }
        row['Status'] = (item.status || 'active').toUpperCase();
        break;

      case 'users':
        row['User ID'] = item.id;
        row['Full Name'] = item.name;
        row['Email'] = item.email;
        row['Phone'] = item.phone || 'N/A';
        row['Role'] = (item.role || 'customer').toUpperCase();
        row['City'] = item.city;
        row['Orders Placed'] = item.ordersCount || 0;
        row['Custom Requests'] = item.requestsCount || 0;
        if (isFounder) {
          row['Lifetime Spend (INR)'] = item.totalSpendRupees || 0;
          row['Lifetime Earnings (INR)'] = item.totalEarningsRupees || 0;
        }
        row['Status'] = (item.status || 'active').toUpperCase();
        row['Joined Date'] = formatTimestamp(item.joinedAt);
        break;

      case 'financials':
        row['Transaction ID'] = item.id || item.transactionId;
        row['Order Reference'] = item.orderId || 'ORD-NVIEL';
        row['Gross Order Value (INR)'] = item.grossAmountRupees || item.amountRupees || 0;
        row['NVIEL 5% Fee (INR)'] = item.platformFeeRupees || 0;
        row['Creator 95% Payout (INR)'] = item.creatorPayoutRupees || 0;
        row['Settlement Route'] = item.settlementAccount || 'Vikash Gupta Primary Bank (HDFC)';
        row['Status'] = item.status || 'SETTLED';
        row['Date'] = formatTimestamp(item.createdAt || item.timestamp);
        break;

      case 'audit_logs':
        row['Log ID'] = item.id;
        row['Timestamp'] = formatTimestamp(item.timestamp);
        row['User'] = `${item.userName} (${item.userEmail})`;
        row['Role'] = item.userRole;
        row['Action Taken'] = item.action;
        row['Category'] = item.category;
        row['Status'] = item.status;
        row['IP Address'] = item.ipAddress || '127.0.0.1';
        row['Details'] = item.details;
        break;

      default:
        Object.keys(item).forEach(key => {
          if (typeof item[key] !== 'object') {
            row[key] = item[key];
          }
        });
    }

    return row;
  });

  // 2. Create Workbook and Primary Data Sheet
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(formattedRows);

  // 3. Compute Auto-Column Widths for pristine presentation
  if (formattedRows.length > 0) {
    const colWidths = Object.keys(formattedRows[0]).map(key => {
      const maxContentLen = Math.max(
        key.length,
        ...formattedRows.map(r => (r[key] ? ('' + r[key]).length : 0))
      );
      return { wch: Math.min(Math.max(maxContentLen + 3, 12), 45) };
    });
    ws['!cols'] = colWidths;
  }

  // 4. Create Metadata Sheet
  const metadataRows = [
    { Parameter: 'NVIEL Marketplace Report', Value: title || `Official ${datasetType.toUpperCase()} Export` },
    { Parameter: 'Generated By', Value: `${authProfile.name} (${authProfile.email})` },
    { Parameter: 'Role Clearance', Value: authProfile.role },
    { Parameter: 'Generated At', Value: new Date().toLocaleString('en-IN') },
    { Parameter: 'Total Records Exported', Value: formattedRows.length },
    { Parameter: 'Data Classification', Value: isFounder ? 'CONFIDENTIAL (Founder Clearance)' : 'INTERNAL OPERATIONS (Restricted)' },
    { Parameter: 'Settlement Escrow Protection', Value: 'Active (NVIEL 5% Platform Fee Rule)' }
  ];
  const metaWs = XLSX.utils.json_to_sheet(metadataRows);
  metaWs['!cols'] = [{ wch: 28 }, { wch: 45 }];

  // 5. Append Sheets and Save File
  const sheetName = datasetType.slice(0, 25).toUpperCase();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.utils.book_append_sheet(wb, metaWs, 'REPORT_METADATA');

  const fileName = `NVIEL_${datasetType.toUpperCase()}_EXPORT_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * Professional PDF Report Generator using jsPDF
 */
export function exportToPdf(options: ExportDataOptions): void {
  const { datasetType, authProfile, data, title, subtitle } = options;
  const isFounder = authProfile.role === 'FOUNDER';

  if (datasetType === 'financials' && !isFounder) {
    appToast.error('Security Alert: Financial export is restricted to the Founder account.');
    return;
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Color Palette
  const darkNavy = [28, 25, 23];
  const amberGold = [217, 119, 6];
  const stoneGray = [120, 113, 108];
  const lightBg = [245, 245, 244];

  // 1. Header Banner
  doc.setFillColor(darkNavy[0], darkNavy[1], darkNavy[2]);
  doc.rect(0, 0, pageWidth, 60, 'F');

  // Brand Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('NVIEL', 40, 36);

  // Header Subtitle
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(217, 119, 6);
  doc.text('HYPERLOCAL CUSTOM COMMERCE & ARTISAN NETWORK', 110, 36);

  // Clearance Tag
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  const clearanceText = `CLEARANCE: ${authProfile.role} | ${authProfile.email}`;
  doc.text(clearanceText, pageWidth - 40, 36, { align: 'right' });

  // 2. Document Title Section
  doc.setTextColor(darkNavy[0], darkNavy[1], darkNavy[2]);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  const reportHeading = title || `NVIEL ${datasetType.toUpperCase()} OPERATIONAL REPORT`;
  doc.text(reportHeading, 40, 90);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(stoneGray[0], stoneGray[1], stoneGray[2]);
  const subHeading = subtitle || `Generated on ${new Date().toLocaleString('en-IN')} | Total Records: ${data.length}`;
  doc.text(subHeading, 40, 106);

  // Divider Line
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(1);
  doc.line(40, 118, pageWidth - 40, 118);

  // 3. Render Table
  let currentY = 140;
  const startX = 40;
  const tableWidth = pageWidth - 80;

  // Define Columns by Dataset
  let columns: { header: string; width: number; key: string }[] = [];

  switch (datasetType) {
    case 'orders':
      columns = [
        { header: 'Order ID', width: 90, key: 'orderId' },
        { header: 'Title / Item', width: 140, key: 'orderTitle' },
        { header: 'Customer', width: 100, key: 'customerName' },
        { header: 'Creator / Studio', width: 110, key: 'creatorName' },
        { header: 'Status', width: 95, key: 'orderStatus' },
        { header: 'Delivery', width: 85, key: 'deliveryStatus' },
        ...(isFounder
          ? [
              { header: 'Gross (INR)', width: 75, key: 'grossAmountRupees' },
              { header: '5% Fee', width: 60, key: 'platformFeeRupees' }
            ]
          : [])
      ];
      break;

    case 'requests':
      columns = [
        { header: 'Request ID', width: 90, key: 'id' },
        { header: 'Title', width: 150, key: 'title' },
        { header: 'Category', width: 110, key: 'category' },
        { header: 'Customer', width: 110, key: 'customerName' },
        { header: 'City', width: 75, key: 'customerCity' },
        { header: 'Bids', width: 45, key: 'bidsCount' },
        { header: 'Status', width: 80, key: 'status' },
        { header: 'Budget (INR)', width: 80, key: 'suggestedBudgetRupees' }
      ];
      break;

    case 'creators':
    case 'businesses':
      columns = [
        { header: 'ID', width: 80, key: 'id' },
        { header: 'Name / Studio', width: 140, key: 'businessName' },
        { header: 'Type', width: 110, key: 'creatorType' },
        { header: 'City', width: 80, key: 'city' },
        { header: 'Rating', width: 60, key: 'rating' },
        { header: 'Orders', width: 55, key: 'ordersCompleted' },
        { header: 'Verified', width: 65, key: 'isVerified' },
        ...(isFounder
          ? [{ header: 'Gross Earned', width: 85, key: 'totalGrossEarningsRupees' }]
          : [])
      ];
      break;

    case 'users':
      columns = [
        { header: 'User ID', width: 80, key: 'id' },
        { header: 'Name', width: 130, key: 'name' },
        { header: 'Email', width: 140, key: 'email' },
        { header: 'Role', width: 75, key: 'role' },
        { header: 'City', width: 85, key: 'city' },
        { header: 'Orders', width: 55, key: 'ordersCount' },
        { header: 'Status', width: 65, key: 'status' }
      ];
      break;

    case 'audit_logs':
      columns = [
        { header: 'Timestamp', width: 110, key: 'timestamp' },
        { header: 'User', width: 110, key: 'userName' },
        { header: 'Role', width: 65, key: 'userRole' },
        { header: 'Action', width: 140, key: 'action' },
        { header: 'Category', width: 95, key: 'category' },
        { header: 'Status', width: 70, key: 'status' },
        { header: 'Details', width: 150, key: 'details' }
      ];
      break;

    default:
      columns = [
        { header: 'Record ID', width: 120, key: 'id' },
        { header: 'Name / Title', width: 200, key: 'name' },
        { header: 'Details', width: 300, key: 'details' }
      ];
  }

  // Draw Table Header
  doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
  doc.rect(startX, currentY, tableWidth, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(darkNavy[0], darkNavy[1], darkNavy[2]);

  let headerX = startX + 6;
  columns.forEach(col => {
    doc.text(col.header, headerX, currentY + 16);
    headerX += col.width;
  });

  currentY += 26;

  // Draw Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  const maxRowsPerPage = 16;
  let rowsDrawn = 0;

  data.forEach((item, index) => {
    if (rowsDrawn >= maxRowsPerPage) {
      doc.addPage();
      currentY = 40;
      rowsDrawn = 0;

      // Draw table header again on new page
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.rect(startX, currentY, tableWidth, 24, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(darkNavy[0], darkNavy[1], darkNavy[2]);

      let newHeaderX = startX + 6;
      columns.forEach(col => {
        doc.text(col.header, newHeaderX, currentY + 16);
        newHeaderX += col.width;
      });
      currentY += 26;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }

    // Alternating row background
    if (index % 2 === 1) {
      doc.setFillColor(250, 250, 249);
      doc.rect(startX, currentY - 3, tableWidth, 18, 'F');
    }

    doc.setTextColor(50, 50, 50);
    let cellX = startX + 6;

    columns.forEach(col => {
      let rawVal = item[col.key];
      if (col.key === 'isVerified') rawVal = rawVal ? 'YES' : 'PENDING';
      if (col.key === 'timestamp' || col.key === 'createdAt') rawVal = formatTimestamp(rawVal);
      if (typeof rawVal === 'number') rawVal = rawVal.toLocaleString('en-IN');
      if (rawVal === undefined || rawVal === null) rawVal = '-';

      const strVal = ('' + rawVal).slice(0, 28);
      doc.text(strVal, cellX, currentY + 10);
      cellX += col.width;
    });

    currentY += 19;
    rowsDrawn++;
  });

  // Footer note on last page
  doc.setFontSize(8);
  doc.setTextColor(stoneGray[0], stoneGray[1], stoneGray[2]);
  doc.text('© 2026 NVIEL Technologies Pvt Ltd. Confidential internal report. Unauthorized distribution prohibited.', startX, pageHeight - 20);

  const fileName = `NVIEL_${datasetType.toUpperCase()}_REPORT_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}
