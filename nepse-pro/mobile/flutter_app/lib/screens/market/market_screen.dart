import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/market_provider.dart';
import '../../widgets/surface_card.dart';
import '../stock_detail/stock_detail_screen.dart';

class MarketScreen extends StatelessWidget {
  const MarketScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final stocks = context.watch<MarketProvider>().sampleStocks;
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: stocks.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final s = stocks[index];
        return InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => StockDetailScreen(stock: s)),
          ),
          child: SurfaceCard(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(s.symbol, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
                    Text(s.sector, style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 12)),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text('NPR ${s.ltp.toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    ChangeText(s.changePct),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
